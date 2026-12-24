// The eraser: which elements a drag passes over, how they look until release, and the one edit that deletes them. Also what any gesture shows while dragging and changes on release. Pure: no herdr imports, so node can test it.

import { hitAll } from "./hit.js";
import { withGroups } from "./group.js";
import { boundText, deleteElements, dragChanges, isDrag } from "./edit.js";
import { resizeOne } from "./resize.js";
import { scaleMany } from "./scale.js";
import { pointChanges } from "./points.js";

// The pointer's path is checked every this many screen px, so a fast drag skips nothing between two moves.
const STEP_PX = 4;
// Excalidraw's ELEMENT_READY_TO_ERASE_OPACITY: what is about to go shows at a fifth of its opacity.
const ERASE_FADE = 0.2;

/** The ids of every element the segment from a to b passes over, and of their groups, each once. @param {import("./scene.js").Element[]} elements */
export function erasedAlong(elements, a, b, zoom) {
  const steps = Math.max(1, Math.ceil((Math.hypot(b.x - a.x, b.y - a.y) * zoom) / STEP_PX));
  const ids = new Set();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    for (const id of hitAll(elements, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) }, zoom)) ids.add(id);
  }
  // A group is erased whole, as in Excalidraw.
  return withGroups(elements, [...ids]);
}

/**
 * An eraser press: a drag that also keeps every element passed so far. A click erases what is under it.
 * @typedef {import("./edit.js").Drag & { erased: string[] }} EraseDrag
 * @returns {EraseDrag}
 */
export const newErase = (elements, point, zoom) => ({ kind: "eraser", ids: [], start: point, at: point, points: [point], erased: erasedAlong(elements, point, point, zoom) });

/** The eraser moved to a point, adding what it passed on the way. @param {EraseDrag} drag @returns {EraseDrag} */
export function eraseTo(elements, drag, point, zoom) {
  const erased = new Set([...drag.erased, ...erasedAlong(elements, drag.at, point, zoom)]);
  return { ...drag, at: point, erased: [...erased] };
}

/** The erased elements and their labels, faded. */
export function fadedElements(elements, ids) {
  const faded = [];
  for (const el of elements.filter((e) => ids.includes(e.id))) {
    for (const e of [el, boundText(elements, el)]) if (e) faded.push({ ...e, opacity: (e.opacity ?? 100) * ERASE_FADE });
  }
  return faded;
}

// A drag's changes: a resize of one element or of several, a point dragged, else a move or a new element.
function changesOf(elements, drag, style) {
  if (drag.kind === "resize") return drag.ids.length > 1 ? scaleMany(elements, drag) : resizeOne(elements, drag);
  if (drag.kind === "point") return pointChanges(elements, drag);
  return dragChanges(elements, drag, style);
}

/** What a gesture in progress would change, to draw it before release: the eraser's faded elements, or a drag's changes once it is a drag. */
export function previewChanges(elements, drag, style, zoom) {
  if (drag.kind === "eraser") return fadedElements(elements, drag.erased);
  return isDrag(drag, zoom) ? changesOf(elements, drag, style) : [];
}

/** The changes a gesture makes on release: the eraser deletes what it passed, a drag makes its changes, a click-sized press makes none. */
export function releaseChanges(elements, drag, style, zoom) {
  if (drag.kind === "eraser") return deleteElements(elements, drag.erased);
  return isDrag(drag, zoom) ? changesOf(elements, drag, style) : [];
}
