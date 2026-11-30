// Excalidraw's keyboard flowchart (packages/element/src/flowchart.ts): Cmd or Ctrl+Arrow adds nodes like the selected one beside it, each linked from it by an elbow arrow.
// Works on the file's raw elements. Pure: no herdr imports, so node can test it.

import { newRectangle, newDiamond, newEllipse, newArrow } from "./build.js";
import { binding, withPoints } from "./arrows.js";

/** The shapes a flowchart grows from (isFlowchartNodeElement). */
export const FLOWCHART_NODES = ["rectangle", "diamond", "ellipse"];
const NEW_NODE = { rectangle: newRectangle, diamond: newDiamond, ellipse: newEllipse };
// Excalidraw's VERTICAL_OFFSET and HORIZONTAL_OFFSET: the gap between a node and the next.
const GAP = 100;
// Excalidraw's PRECISION, so a node a full gap away is not counted as in the way.
const PRECISION = 1e-4;
// How far past a node's outline a link arrow ends, as createBindingArrow's PADDING.
const LINK_GAP = 6;
// Excalidraw stores an elbow arrow's end at the middle of a side as 0.5001 of it (normalizeFixedPoint), so the side it leaves by is never in doubt.
const MIDDLE = 0.5001;

/** @typedef {"up" | "down" | "left" | "right"} Direction */
/** The nodes waiting for Cmd or Ctrl to be let go: their direction, how many, and where the cluster starts across (null before it is first placed). @typedef {{ direction: Direction, count: number, crossStart: number | null }} Cluster */

/** The direction an arrow key points, or null for any other key. @returns {Direction | null} */
export const directionOf = (key) => (["up", "down", "left", "right"].includes(key) ? key : null);

const isLinear = (el) => ["arrow", "line", "freedraw"].includes(el.type);
const boundsOf = (el) => [el.x, el.y, el.x + el.width, el.y + el.height];

/** Every other element linked to the node through arrows bound at both ends, near ones first (getConnectedFlowchartNodes). @param {object[]} elements raw */
export function connectedNodes(elements, node) {
  const neighbours = new Map();
  const link = (from, to) => neighbours.set(from, [...(neighbours.get(from) ?? []), to]);
  for (const el of elements) {
    if (el.type !== "arrow" || !el.startBinding || !el.endBinding) continue;
    link(el.startBinding.elementId, el.endBinding.elementId);
    link(el.endBinding.elementId, el.startBinding.elementId);
  }
  const seen = new Set([node.id]), queue = [node.id], found = [];
  for (let i = 0; i < queue.length; i++) {
    for (const id of neighbours.get(queue[i]) ?? []) {
      if (seen.has(id)) continue;
      seen.add(id);
      const el = elements.find((e) => e.id === id);
      if (el && !isLinear(el)) { found.push(el); queue.push(id); }
    }
  }
  return found;
}

function mergeIntervals(intervals) {
  const merged = [];
  for (const interval of [...intervals].sort((a, b) => a.start - b.start)) {
    const last = merged[merged.length - 1];
    if (last && interval.start <= last.end) last.end = Math.max(last.end, interval.end);
    else merged.push({ ...interval });
  }
  return merged;
}

const isFree = (start, size, occupied) => occupied.every((o) => start + size <= o.start || start >= o.end);

// The start nearest `ideal` for a run of `size` clear of every occupied interval; a tie goes to the later one.
function nearestFree(ideal, size, occupied) {
  if (isFree(ideal, size, occupied)) return ideal;
  const starts = [-Infinity, ...occupied.map((o) => o.end)], ends = [...occupied.map((o) => o.start), Infinity];
  let best = ideal, bestDistance = Infinity;
  for (let i = 0; i < starts.length; i++) {
    if (ends[i] - starts[i] < size) continue;
    const start = Math.min(Math.max(ideal, starts[i]), ends[i] - size);
    if (Math.abs(start - ideal) <= bestDistance) { best = start; bestDistance = Math.abs(start - ideal); }
  }
  return best;
}

/** Where the new nodes go along the direction, and the stretches across it taken by obstacles in their band, widened by a gap so the cluster keeps clear of them. */
function band(parent, direction, obstacles) {
  const horizontal = direction === "left" || direction === "right", forward = direction === "right" || direction === "down";
  const size = horizontal ? parent.width : parent.height, parentStart = horizontal ? parent.x : parent.y;
  const primaryStart = forward ? parentStart + size + GAP : parentStart - GAP - size;
  // The band stops at the parent's facing edge, so the parent's own row is not in it.
  const [zoneStart, zoneEnd] = forward ? [parentStart + size, primaryStart + size + GAP] : [primaryStart - GAP, parentStart];
  const inZone = obstacles.filter((b) => (horizontal ? b[0] : b[1]) < zoneEnd - PRECISION && (horizontal ? b[2] : b[3]) > zoneStart + PRECISION);
  const occupied = mergeIntervals(inZone.map((b) => ({ start: (horizontal ? b[1] : b[0]) - GAP, end: (horizontal ? b[3] : b[2]) + GAP })));
  return { horizontal, primaryStart, occupied };
}

/**
 * The top left of each of `count` nodes the parent's size, one gap beyond it, as Excalidraw's placeCluster: centred on the parent across the direction when that is free, else in the nearest free slot.
 * A cluster already shown that an obstacle pushed off centre keeps its nodes where they are as it grows, unless the grown one fits centred again.
 * @param {Cluster} cluster @param {number[][]} obstacles [minX, minY, maxX, maxY] of each
 */
export function placeCluster(parent, cluster, obstacles) {
  const { horizontal, primaryStart, occupied } = band(parent, cluster.direction, obstacles);
  const nodeCross = horizontal ? parent.height : parent.width;
  const parentCentre = horizontal ? parent.y + parent.height / 2 : parent.x + parent.width / 2;
  const step = nodeCross + GAP, size = cluster.count * nodeCross + (cluster.count - 1) * GAP;
  const centred = parentCentre - size / 2;
  const sticky = cluster.crossStart;
  const offCentre = (start) => Math.abs(start + size / 2 - parentCentre);
  const anchored = sticky === null ? null : [centred, sticky, sticky - step].filter((s) => isFree(s, size, occupied)).sort((a, b) => offCentre(a) - offCentre(b))[0] ?? null;
  const crossStart = anchored ?? nearestFree(centred, size, occupied);
  const positions = Array.from({ length: cluster.count }, (_, i) => (horizontal ? { x: primaryStart, y: crossStart + i * step } : { x: crossStart + i * step, y: primaryStart }));
  return { positions, crossStart };
}

// The middle of a node's side facing the direction, LINK_GAP out from it.
function sidePoint(node, direction) {
  const cx = node.x + node.width * MIDDLE, cy = node.y + node.height * MIDDLE;
  if (direction === "up") return { x: cx, y: node.y - LINK_GAP };
  if (direction === "down") return { x: cx, y: node.y + node.height + LINK_GAP };
  if (direction === "left") return { x: node.x - LINK_GAP, y: cy };
  return { x: node.x + node.width + LINK_GAP, y: cy };
}

const OPPOSITE = { up: "down", down: "up", left: "right", right: "left" };

/** An elbow arrow from the parent's side to the facing side of the new node, bound at both ends; off to one side it bends halfway across the gap, as Excalidraw routes it. @param {Direction} direction */
export function linkArrow(parent, node, direction) {
  const a = sidePoint(parent, direction), b = sidePoint(node, OPPOSITE[direction]);
  const vertical = direction === "up" || direction === "down";
  const mid = vertical ? (a.y + b.y) / 2 : (a.x + b.x) / 2;
  const bends = vertical ? [[a.x, mid], [b.x, mid]] : [[mid, a.y], [mid, b.y]];
  const inLine = vertical ? a.x === b.x : a.y === b.y;
  const pts = [[a.x, a.y], ...(inLine ? [] : bends), [b.x, b.y]];
  const { strokeColor, strokeStyle, strokeWidth, opacity } = parent;
  const arrow = newArrow(a, b, { strokeColor, strokeStyle, strokeWidth, opacity, backgroundColor: "transparent" });
  return { ...withPoints({ ...arrow, elbowed: true, roughness: parent.roughness ?? 0 }, pts), startBinding: binding(parent, a), endBinding: binding(node, b) };
}

// A node of the parent's type, size and style at a point, as cloneFlowchartNode makes it.
function cloneNode(parent, at) {
  const { strokeColor, backgroundColor, strokeWidth, strokeStyle, opacity } = parent;
  const node = NEW_NODE[parent.type]({ ...at, width: parent.width, height: parent.height }, { strokeColor, backgroundColor, strokeWidth, strokeStyle, opacity, edges: "sharp" });
  return { ...node, roundness: parent.roundness ?? null, roughness: parent.roughness ?? 0, fillStyle: parent.fillStyle ?? "solid" };
}

/**
 * What adding a cluster of nodes beside the parent writes, as Excalidraw's addNewNodes: the parent listing the new arrows first, then each node and its arrow.
 * Also where the cluster starts across, for the next press, and the first node, which is selected once they are added.
 * @param {object[]} elements raw @param {Cluster} cluster
 */
export function newNodes(elements, parent, cluster) {
  const obstacles = connectedNodes(elements, parent).map(boundsOf);
  const { positions, crossStart } = placeCluster(parent, cluster, obstacles);
  const added = [];
  for (const at of positions) {
    const node = cloneNode(parent, at);
    const arrow = linkArrow(parent, node, cluster.direction);
    added.push({ ...node, boundElements: [{ id: arrow.id, type: "arrow" }] }, arrow);
  }
  const links = added.filter((el) => el.type === "arrow").map((el) => ({ id: el.id, type: "arrow" }));
  const linked = { ...parent, boundElements: [...(parent.boundElements ?? []), ...links] };
  return { changes: [linked, ...added], crossStart, first: added[0].id };
}
