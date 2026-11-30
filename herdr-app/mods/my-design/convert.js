// Switching the selection to another type, as Excalidraw's ConvertElementTypePopup does on Tab: rectangles, diamonds and ellipses among themselves, or lines and free arrows among
// line, sharp, curved and elbow. A shape keeps its box, style and label, its label shrunk to fit; arrows bound to it move to its new outline. Pure: no herdr imports, so node can test it.

import { roundnessFor, textSize } from "./build.js";
import { boundText, placeLabel } from "./edit.js";
import { fitLabel, labelMaxWidth, labelMaxHeight } from "./label.js";
import { wrapText } from "./wrap.js";
import { edgePoint, binding, followEnd, withPoints } from "./arrows.js";
import { elbowPoints, fixedSegmentsOf } from "./elbow.js";

// The order Tab steps through.
export const SHAPE_TYPES = ["rectangle", "diamond", "ellipse"];
export const LINEAR_TYPES = ["line", "sharpArrow", "curvedArrow", "elbowArrow"];
// The heads a new arrow gets in the pane (build.js newArrow), where Excalidraw uses its current arrowheads.
const START_HEAD = null;
const END_HEAD = "triangle";

/**
 * What the row remembers from when it opened, so stepping back restores what was there (FONT_SIZE_CONVERSION_CACHE and LINEAR_ELEMENT_CONVERSION_CACHE):
 * each label's font size by its shape's id, and each line or arrow as it was in each of its types, by "id:type".
 * @typedef {{ kind: "shape" | "linear", fontSizes: Record<string, number>, linear: Record<string, object> }} Memory
 */

/** The type Tab names a line or arrow by (getLinearElementSubType). */
export const linearType = (el) => (el.type === "line" ? "line" : el.elbowed ? "elbowArrow" : el.roundness ? "curvedArrow" : "sharpArrow");

// A line, or an arrow bound to nothing and with no label (isEligibleLinearElement).
const isFreeLinear = (elements, el) => el.type === "line" || (el.type === "arrow" && !el.startBinding && !el.endBinding && !boundText(elements, el));
const selectedOf = (elements, ids) => elements.filter((el) => ids.includes(el.id));

/** "shape" when any selected element is a rectangle, diamond or ellipse, else "linear" when any is a line or free arrow, else null: nothing to switch (getConversionTypeFromElements). */
export function conversionKind(elements, ids) {
  const picked = selectedOf(elements, ids);
  if (picked.some((el) => SHAPE_TYPES.includes(el.type))) return "shape";
  return picked.some((el) => isFreeLinear(elements, el)) ? "linear" : null;
}

/** The selected elements a switch of this kind changes. @param {"shape" | "linear"} kind */
export function switchable(elements, ids, kind) {
  const picked = selectedOf(elements, ids);
  return kind === "shape" ? picked.filter((el) => SHAPE_TYPES.includes(el.type)) : picked.filter((el) => isFreeLinear(elements, el));
}

/** The type they all have, or null when they differ. */
export function commonType(elements, ids, kind) {
  const types = switchable(elements, ids, kind).map((el) => (kind === "shape" ? el.type : linearType(el)));
  return types.length && types.every((t) => t === types[0]) ? types[0] : null;
}

/** The type Tab ("right") or Shift+Tab ("left") switches to: the next one after their common type, or from the start when they differ. */
export function nextType(elements, ids, kind, direction) {
  const order = kind === "shape" ? SHAPE_TYPES : LINEAR_TYPES;
  const step = direction === "left" ? -1 : 1;
  return order[(order.indexOf(commonType(elements, ids, kind)) + order.length + step) % order.length];
}

/** The memory with what it has not seen yet added: the labels' font sizes and the lines and arrows as they are now. @param {Memory} memory @returns {Memory} */
export function remember(memory, elements, ids) {
  const fontSizes = { ...memory.fontSizes }, linear = { ...memory.linear };
  for (const el of switchable(elements, ids, memory.kind)) {
    const label = memory.kind === "shape" ? boundText(elements, el) : null;
    if (label && fontSizes[el.id] === undefined) fontSizes[el.id] = label.fontSize;
    if (memory.kind === "linear") linear[`${el.id}:${linearType(el)}`] ??= el;
  }
  return { ...memory, fontSizes, linear };
}

/** The changes that switch the selection to `type`, for one write: none for what already has it. @param {Memory} memory */
export function switchChanges(elements, ids, memory, type) {
  const picked = switchable(elements, ids, memory.kind);
  if (memory.kind === "linear") return picked.filter((el) => linearType(el) !== type).map((el) => switchLinear(el, type, memory));
  const changes = new Map();
  for (const el of picked.filter((s) => s.type !== type)) switchShape(elements, changes, el, { type, fontSize: memory.fontSizes[el.id] });
  return [...changes.values()];
}

// A shape takes the new type and keeps its roundness as the new type writes it; its label goes back to its first font size, shrunk until it fits.
function switchShape(elements, changes, el, { type, fontSize }) {
  let shape = { ...el, type, roundness: el.roundness ? roundnessFor(type, "round") : el.roundness };
  const label = boundText(elements, el);
  if (label) {
    const fitted = shrinkToFit(label, shape, fontSize ?? label.fontSize);
    shape = fitted.container;
    changes.set(label.id, fitted.label);
  }
  changes.set(el.id, shape);
  for (const arrow of elements.filter((a) => a.type === "arrow" && (a.startBinding?.elementId === el.id || a.endBinding?.elementId === el.id))) {
    const moved = toOutline(changes.get(arrow.id) ?? arrow, shape);
    changes.set(arrow.id, moved);
    const arrowLabel = boundText(elements, arrow);
    if (arrowLabel) changes.set(arrowLabel.id, placeLabel(arrowLabel, moved));
  }
}

// adjustBoundTextSize: a size smaller each time until the label's lines fit the room, then wrapped and placed in it.
function shrinkToFit(label, container, fontSize) {
  const maxWidth = labelMaxWidth(container, fontSize), maxHeight = labelMaxHeight(container);
  let size = fontSize;
  let box = textSize(wrapText(label.text, size, maxWidth), size, label.lineHeight);
  while ((box.width > maxWidth || box.height > maxHeight) && size > 0) {
    size -= 1;
    box = textSize(label.text, size, label.lineHeight);
  }
  return fitLabel({ ...label, fontSize: size }, container);
}

// reanchorBindingsToOutline and updateBoundPoint: a bound end goes onto the new outline, the binding gap out, along the line from the shape's centre, and its binding follows.
// An end bound inside the shape stays.
function toOutline(arrow, shape) {
  let moved = arrow;
  for (const end of ["start", "end"]) {
    const key = `${end}Binding`;
    if (arrow[key]?.elementId !== shape.id || arrow[key].mode === "inside") continue;
    const [px, py] = end === "start" ? moved.points[0] : moved.points[moved.points.length - 1];
    const at = { x: moved.x + px, y: moved.y + py };
    const to = edgePoint(shape, at);
    if (Math.hypot(to.x - at.x, to.y - at.y) < 0.01) continue;
    moved = { ...followEnd(moved, end, to.x - at.x, to.y - at.y), [key]: { ...arrow[key], fixedPoint: binding(shape, to).fixedPoint } };
  }
  return moved;
}

// convertElementType for lines and arrows: what was there in that type comes back; else the fields the new type has, and for an elbow arrow right-angled points.
function switchLinear(el, type, memory) {
  const was = memory.linear[`${el.id}:${type}`];
  // The current version, or the write would take the remembered copy for an older one and keep the file's.
  if (was) return { ...was, version: el.version, versionNonce: el.versionNonce };
  const { elbowed, fixedSegments, startIsSpecial, endIsSpecial, polygon, ...base } = el;
  if (type === "elbowArrow") return toElbow({ ...base, type: "arrow", elbowed: true, roundness: null, startIsSpecial: false, endIsSpecial: false });
  const next = type === "line"
    ? { ...base, type, startArrowhead: null, endArrowhead: null, polygon: polygon ?? false }
    : { ...base, type: "arrow", elbowed: false, roundness: type === "curvedArrow" ? roundnessFor("arrow", "round") : null, startArrowhead: START_HEAD, endArrowhead: END_HEAD };
  // One switched before takes back the points it had as a line or a sharp or curved arrow (curved to elbow to line, say), from where it is now.
  const similar = ["line", "sharpArrow", "curvedArrow"].map((t) => memory.linear[`${el.id}:${t}`]).find(Boolean);
  return similar ? withPoints(next, similar.points.map(([x, y]) => [next.x + x, next.y + y])) : next;
}

function toElbow(arrow) {
  const pts = withPoints(arrow, elbowPoints(arrow.points).map(([x, y]) => [arrow.x + x, arrow.y + y]));
  return { ...pts, fixedSegments: fixedSegmentsOf(pts.points), endArrowhead: "arrow" };
}
