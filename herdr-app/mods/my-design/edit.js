// The pane's edits as lists of changed raw elements for writeElements: draw, move, delete and restyle, each on any number of elements; editing.js sets a label or text. Every field the pane does not touch is kept. Pure: no herdr imports, so node can test it.

import { newRectangle, newDiamond, newEllipse, newLine, newFreedraw, boxFromDrag, roundnessFor } from "./build.js";
import { centre, createArrow, followEnd, pointAlong } from "./arrows.js";

// The shapes drawn by dragging out their box.
const NEW_BOX = { rectangle: newRectangle, diamond: newDiamond, ellipse: newEllipse };
// The types whose edges Excalidraw lets you change (canChangeRoundness).
export const ROUNDED = ["rectangle", "diamond", "line"];

const find = (elements, id) => elements.find((el) => el.id === id) ?? null;
// An element as this edit has changed it so far, so two changes to one element add up.
const latest = (changes, elements, id) => changes.get(id) ?? find(elements, id);
const boundTo = (elements, id) => elements.filter((el) => el.type === "arrow" && (el.startBinding?.elementId === id || el.endBinding?.elementId === id));

/** The text bound to a container, or null. */
export const boundText = (elements, container) => elements.find((el) => el.type === "text" && el.containerId === container.id) ?? null;

/** Where Excalidraw centres a container's label: the middle of a shape's box, or labelPosition (default halfway) along an arrow by length. */
export function labelCentre(container, label) {
  if (container.type !== "arrow") return centre(container);
  return pointAlong(container.points.map(([x, y]) => [container.x + x, container.y + y]), label?.labelPosition ?? 0.5);
}

/** The label moved so it is centred on its container. */
export function placeLabel(label, container) {
  const c = labelCentre(container, label);
  return { ...label, x: c.x - label.width / 2, y: c.y - label.height / 2 };
}

// A press that moves less than this, in screen px, is a click: it selects, it does not move or draw.
const MIN_DRAG_PX = 4;
// A pen stroke keeps a pointer position only this far, in screen px, from the last one it kept.
const MIN_PEN_STEP_PX = 1;

/**
 * A press being dragged: from start to at, the ids it moves, and for the pen every point it has kept. A box selects what it covers and changes nothing.
 * @typedef {{ kind: "move" | "box" | "rectangle" | "diamond" | "ellipse" | "arrow" | "line" | "freedraw" | "eraser", ids: string[], start: { x: number, y: number }, at: { x: number, y: number }, points: { x: number, y: number }[] }} Drag
 */

/** @returns {Drag} */
export const newDrag = (kind, ids, point) => ({ kind, ids, start: point, at: point, points: [point] });

/** The drag with the pointer at a scene point. @param {Drag} drag @returns {Drag} */
export function dragTo(drag, point, zoom) {
  const last = drag.points[drag.points.length - 1];
  const keep = drag.kind === "freedraw" && Math.hypot(point.x - last.x, point.y - last.y) * zoom >= MIN_PEN_STEP_PX;
  return { ...drag, at: point, points: keep ? [...drag.points, point] : drag.points };
}

/** True once a press has moved far enough to be a drag. A box, diamond or ellipse needs both sides that long, so a click or a sliver draws nothing; a pen stroke needs any point that far out, so a loop back to its start still counts. @param {Drag} drag */
export function isDrag(drag, zoom) {
  const far = (p) => Math.hypot(p.x - drag.start.x, p.y - drag.start.y) * zoom >= MIN_DRAG_PX;
  if (drag.kind === "freedraw") return drag.points.some(far);
  const dx = Math.abs(drag.at.x - drag.start.x) * zoom, dy = Math.abs(drag.at.y - drag.start.y) * zoom;
  return NEW_BOX[drag.kind] ? dx >= MIN_DRAG_PX && dy >= MIN_DRAG_PX : far(drag.at);
}

/** The changes a drag makes, the dragged or new element first: a moved element, a new box, diamond or ellipse, a new arrow or line, or a pen stroke. @param {Drag} drag */
export function dragChanges(elements, drag, style) {
  if (drag.kind === "freedraw") return [newFreedraw(drag.points, style)];
  if (drag.kind === "box") return [];
  if (drag.kind === "move") return moveElements(elements, drag.ids, drag.at.x - drag.start.x, drag.at.y - drag.start.y);
  if (NEW_BOX[drag.kind]) return [NEW_BOX[drag.kind](boxFromDrag(drag.start, drag.at), style)];
  if (drag.kind === "line") return [newLine(drag.start, drag.at, style)];
  return createArrow(elements, drag.start, drag.at, style);
}

/**
 * Moves the selected elements and their labels together. An arrow bound to a moved shape follows it: wholly when both its ends move, else by the end that moves.
 * A moved arrow lets go of the shapes it leaves behind. With others, a selected elbow arrow bound at both ends moves only with both its shapes, else it follows them, as in Excalidraw's dragSelectedElements.
 */
export function moveElements(elements, ids, dx, dy) {
  const moved = ids.map((id) => find(elements, id)).filter((el) => el && !heldByShapes(el, ids));
  const movedIds = moved.map((el) => el.id);
  const changes = new Map();
  for (const el of moved) {
    changes.set(el.id, { ...el, x: el.x + dx, y: el.y + dy });
    const label = boundText(elements, el);
    if (label) changes.set(label.id, { ...label, x: label.x + dx, y: label.y + dy });
  }
  for (const el of moved) if (el.type === "arrow") unbindArrow(elements, changes, el, movedIds);
  const shapes = moved.filter((el) => el.type !== "arrow").map((el) => el.id);
  const bound = (arrow) => [arrow.startBinding, arrow.endBinding].some((b) => b && shapes.includes(b.elementId));
  for (const arrow of elements.filter((el) => el.type === "arrow" && !movedIds.includes(el.id) && bound(el))) {
    const followed = followShapes(arrow, shapes, dx, dy);
    changes.set(arrow.id, followed);
    const label = boundText(elements, arrow);
    if (label) changes.set(label.id, placeLabel(label, followed));
  }
  return [...changes.values()];
}

const heldByShapes = (el, ids) => ids.length > 1 && el.elbowed === true && el.startBinding && el.endBinding && !(ids.includes(el.startBinding.elementId) && ids.includes(el.endBinding.elementId));

function followShapes(arrow, shapes, dx, dy) {
  const starts = shapes.includes(arrow.startBinding?.elementId), ends = shapes.includes(arrow.endBinding?.elementId);
  if (starts && ends) return { ...arrow, x: arrow.x + dx, y: arrow.y + dy };
  return followEnd(arrow, starts ? "start" : "end", dx, dy);
}

/**
 * The arrows bound to a shape that grew, shrank or moved from box `before` to box `after`, each bound end kept at its fixedPoint on the new box as Excalidraw's updateBoundElements does, with their labels recentred.
 * A binding with no fixedPoint (focus and gap only) keeps the end's place in the old box.
 */
export function followResize(elements, before, after) {
  const changes = [];
  for (const arrow of boundTo(elements, before.id)) {
    let moved = arrow;
    for (const end of ["start", "end"]) {
      if (arrow[`${end}Binding`]?.elementId !== before.id) continue;
      const [fx, fy] = arrow[`${end}Binding`].fixedPoint ?? placeInBox(arrow, end, before);
      moved = followEnd(moved, end, after.x - before.x + fx * (after.width - before.width), after.y - before.y + fy * (after.height - before.height));
    }
    changes.push(moved);
    const label = boundText(elements, arrow);
    if (label) changes.push(placeLabel(label, moved));
  }
  return changes;
}

function placeInBox(arrow, end, box) {
  const [px, py] = end === "start" ? arrow.points[0] : arrow.points[arrow.points.length - 1];
  return [(arrow.x + px - box.x) / (box.width || 1), (arrow.y + py - box.y) / (box.height || 1)];
}

/** Clears an arrow's bindings, but those to the shapes in `keep`, and takes it off those shapes' boundElements. */
function unbindArrow(elements, changes, arrow, keep = []) {
  const cleared = {};
  for (const end of ["startBinding", "endBinding"]) {
    if (!arrow[end] || keep.includes(arrow[end].elementId)) continue;
    forget(elements, changes, arrow[end].elementId, arrow.id);
    cleared[end] = null;
  }
  changes.set(arrow.id, { ...latest(changes, elements, arrow.id), ...cleared });
}

/** Takes id off the holder's boundElements. */
function forget(elements, changes, holderId, id) {
  const holder = latest(changes, elements, holderId);
  if (holder) changes.set(holderId, { ...holder, boundElements: (holder.boundElements ?? []).filter((b) => b.id !== id) });
}

/** Marks elements and their labels deleted and removes every binding and boundElements entry naming them. Each delete sees the ones before it, so an arrow and its shape deleted together come out right in either order. */
export function deleteElements(elements, ids) {
  const changes = new Map();
  let current = elements;
  for (const id of ids) {
    for (const el of deleteOne(current, id)) changes.set(el.id, el);
    current = elements.map((el) => changes.get(el.id) ?? el);
  }
  return [...changes.values()];
}

function deleteOne(elements, id) {
  const el = find(elements, id);
  if (!el) return [];
  const changes = new Map();
  const label = boundText(elements, el);
  if (label) changes.set(label.id, { ...label, isDeleted: true });
  if (el.containerId) forget(elements, changes, el.containerId, id);
  if (el.type === "arrow") unbindArrow(elements, changes, el);
  for (const arrow of boundTo(elements, id)) {
    const a = latest(changes, elements, arrow.id);
    changes.set(a.id, {
      ...a,
      startBinding: a.startBinding?.elementId === id ? null : a.startBinding,
      endBinding: a.endBinding?.elementId === id ? null : a.endBinding,
    });
  }
  changes.set(id, { ...latest(changes, elements, id), isDeleted: true });
  return [...changes.values()];
}

/**
 * Gives an element one change from the properties panel: a field of its Style. Edges set roundness as Excalidraw writes it for the type, on the types that have edges; a background also sets a solid fill, the only fill the pane draws.
 * Stroke colour and opacity reach its label too, as Excalidraw's do. @param {Partial<import("./build.js").Style>} change
 */
export function styleChanges(elements, id, change) {
  const el = find(elements, id);
  if (!el) return [];
  const { edges, ...fields } = change;
  const next = { ...el, ...fields };
  if (edges && ROUNDED.includes(el.type)) next.roundness = roundnessFor(el.type, edges);
  if (change.backgroundColor) next.fillStyle = "solid";
  const label = boundText(elements, el);
  if (!label || (change.strokeColor === undefined && change.opacity === undefined)) return [next];
  return [next, { ...label, strokeColor: change.strokeColor ?? label.strokeColor, opacity: change.opacity ?? label.opacity }];
}
