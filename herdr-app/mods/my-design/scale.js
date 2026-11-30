// Resizing several selected elements together by a handle on the box around them, as Excalidraw's resizeMultipleElements does for elements that are not rotated or grouped.
// Each element is scaled about the side or corner opposite the handle (the centre with alt), and mirrored once dragged past it. Pure: no herdr imports, so node can test it.

import { elementBounds, sceneBounds } from "./bounds.js";
import { boundText, followResize } from "./edit.js";
import { fitLabelAfterResize } from "./label.js";
import { handlePoint } from "./handles.js";
import { resizePointer, fitToBox } from "./resize.js";

const OPPOSITE = { n: "s", s: "n", e: "w", w: "e", nw: "se", ne: "sw", sw: "ne", se: "nw" };

/**
 * How far the box scales each way about which point, and which ways it flips (getNextMultipleWidthAndHeightFromPointer); null when it would be flat.
 * Shift, or any free text in the selection, keeps the aspect ratio.
 * @param {import("./bounds.js").Box} box @param {import("./resize.js").ResizeDrag} drag
 */
export function multiScale(box, drag, keepRatio) {
  const h = drag.handle, p = resizePointer(drag);
  const anchor = drag.alt ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : handlePoint(box, OPPOSITE[h]);
  const sides = drag.alt ? 2 : 1, dx = p.x - anchor.x, dy = p.y - anchor.y;
  const across = h.includes("e") || h.includes("w"), down = h.includes("n") || h.includes("s");
  const largest = Math.max(Math.abs(dx) / box.width || 0, Math.abs(dy) / box.height || 0) * sides;
  const width = drag.shift ? box.width * largest : across ? Math.abs(dx) * sides : box.width;
  const height = drag.shift ? box.height * largest : down ? Math.abs(dy) * sides : box.height;
  if (width === 0 || height === 0) return null;
  let x = across ? width / (box.width || 1) : 1, y = down ? height / (box.height || 1) : 1;
  if (keepRatio) {
    const scale = h.length === 2 ? Math.max(width / (box.width || 1), height / (box.height || 1)) : across ? x : y;
    x = scale;
    y = scale;
  }
  const flip = { x: h.includes("e") ? dx < 0 : h.includes("w") ? dx > 0 : false, y: h.includes("s") ? dy < 0 : h.includes("n") ? dy > 0 : false };
  return { anchor, x, y, flip };
}

/** The box `from` scaled about the anchor and mirrored where flipped. */
function scaleBox(from, { anchor, x, y, flip }) {
  const mapX = (v) => anchor.x + (flip.x ? -1 : 1) * x * (v - anchor.x), mapY = (v) => anchor.y + (flip.y ? -1 : 1) * y * (v - anchor.y);
  return { x: Math.min(mapX(from.x), mapX(from.x + from.width)), y: Math.min(mapY(from.y), mapY(from.y + from.height)), width: from.width * x, height: from.height * y };
}

/**
 * The changes from dragging a handle of a multi-selection: every element scaled, a free text's font with it, each label refitted (its font scaled too when the aspect ratio is kept),
 * and the arrows outside the selection that are bound to a scaled shape following it. @param {import("./resize.js").ResizeDrag} drag
 */
export function scaleMany(elements, drag) {
  const picked = drag.ids.map((id) => elements.find((el) => el.id === id)).filter((el) => el);
  const keepRatio = drag.shift || picked.some((el) => el.type === "text");
  const scale = picked.length ? multiScale(sceneBounds(picked), drag, keepRatio) : null;
  if (!scale) return [];
  const changes = new Map();
  for (const el of picked) {
    const from = elementBounds(el);
    const scaled = { ...el, ...fitToBox(el, from, scaleBox(from, scale), scale.flip) };
    if (el.type === "text") scaled.fontSize = el.fontSize * scale.x;
    const label = boundText(elements, el);
    const fitted = label ? fitLabelAfterResize({ ...label, fontSize: keepRatio ? label.fontSize * scale.x : label.fontSize }, scaled, drag.handle) : null;
    changes.set(el.id, fitted ? fitted.container : scaled);
    if (fitted) changes.set(label.id, fitted.label);
  }
  // A selected arrow is scaled with the rest, so only the arrows left out follow, each seeing what the shapes before moved it to.
  const isPicked = (c) => drag.ids.includes(c.id) || drag.ids.includes(c.containerId);
  for (const el of picked.filter((e) => e.type !== "arrow")) {
    const current = elements.map((e) => changes.get(e.id) ?? e);
    for (const c of followResize(current, el, changes.get(el.id))) if (!isPicked(c)) changes.set(c.id, c);
  }
  return [...changes.values()];
}
