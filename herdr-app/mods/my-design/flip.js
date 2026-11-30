// Flip horizontal and Flip vertical, as Excalidraw's actionFlip does them: the selection mirrored about the middle of the box around it. Pure: no herdr imports, so node can test it.

import { elementBounds, sceneBounds } from "./bounds.js";
import { boundText, followResize } from "./edit.js";
import { fitLabel } from "./label.js";
import { fitToBox } from "./resize.js";

const TURN = 2 * Math.PI;

/**
 * The changes a flip makes. When only bound arrows are selected their arrowheads swap ends, as in Excalidraw. Otherwise each selected element is mirrored across the middle of the selection,
 * points and all, a turned one turning the other way; labels are placed again, text is never mirrored, and arrows left out that are bound to a mirrored shape follow it.
 * @param {object[]} elements raw @param {string[]} selected @param {"horizontal" | "vertical"} direction
 */
export function flipChanges(elements, selected, direction) {
  const picked = elements.filter((el) => selected.includes(el.id) && el.isDeleted !== true);
  if (!picked.length) return [];
  if (picked.every((el) => el.type === "arrow" && (el.startBinding || el.endBinding))) {
    return picked.map((el) => ({ ...el, startArrowhead: el.endArrowhead ?? null, endArrowhead: el.startArrowhead ?? null }));
  }
  const box = sceneBounds(picked), horizontal = direction === "horizontal";
  const changes = new Map();
  for (const el of picked) {
    const from = elementBounds(el);
    const to = horizontal ? { ...from, x: 2 * box.x + box.width - from.x - from.width } : { ...from, y: 2 * box.y + box.height - from.y - from.height };
    const mirrored = { ...el, ...fitToBox(el, from, to, { x: horizontal, y: !horizontal }), ...(el.angle && { angle: (TURN - el.angle) % TURN }) };
    changes.set(el.id, mirrored);
    const label = boundText(elements, el);
    if (label) changes.set(label.id, fitLabel(label, mirrored).label);
  }
  const ids = picked.map((el) => el.id);
  for (const arrow of picked.filter((el) => el.type === "arrow")) rebind(elements, changes, arrow, { horizontal, ids });
  for (const el of picked.filter((e) => e.type !== "arrow")) {
    const current = elements.map((e) => changes.get(e.id) ?? e);
    for (const c of followResize(current, el, changes.get(el.id))) if (!ids.includes(c.id) && !ids.includes(c.containerId)) changes.set(c.id, c);
  }
  return [...changes.values()];
}

// A mirrored arrow's end on a mirrored shape keeps to the mirrored side of it; an end on a shape left behind lets go, as Excalidraw unbinds an arrow moved off its shape.
function rebind(elements, changes, arrow, { horizontal, ids }) {
  let next = changes.get(arrow.id);
  for (const end of ["startBinding", "endBinding"]) {
    const b = arrow[end];
    if (!b) continue;
    if (ids.includes(b.elementId)) {
      if (b.fixedPoint) next = { ...next, [end]: { ...b, fixedPoint: horizontal ? [1 - b.fixedPoint[0], b.fixedPoint[1]] : [b.fixedPoint[0], 1 - b.fixedPoint[1]] } };
      continue;
    }
    next = { ...next, [end]: null };
    const holder = changes.get(b.elementId) ?? elements.find((el) => el.id === b.elementId);
    if (holder) changes.set(holder.id, { ...holder, boundElements: (holder.boundElements ?? []).filter((x) => x.id !== arrow.id) });
  }
  changes.set(arrow.id, next);
}
