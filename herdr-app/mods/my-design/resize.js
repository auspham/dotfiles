// Resizing one element by a handle, as Excalidraw's resizeSingleElement and resizeSingleTextElement do for an element that is not rotated.
// Worked out from the element as it was at the press and the pointer now, so the preview and the write on release agree. Pure: no herdr imports, so node can test it.

import { elementBounds } from "./bounds.js";
import { boundText, followResize } from "./edit.js";
import { fitLabelAfterResize, labelMaxWidth, BOUND_TEXT_PADDING } from "./label.js";
import { wrapText } from "./wrap.js";
import { textSize, lineWidth, FONT_SIZE, LINE_HEIGHT } from "./build.js";

const MIN_FONT_SIZE = 1;

/**
 * A press on a resize handle being dragged; shift keeps the aspect ratio and alt resizes from the centre, as read on the last move.
 * @typedef {import("./edit.js").Drag & { handle: import("./handles.js").Handle, offset: { x: number, y: number }, shift: boolean, alt: boolean }} ResizeDrag
 * @typedef {import("./bounds.js").Box} Box
 */

/** Where the handle's own point is now: the pointer less the press's offset from it. @param {ResizeDrag} drag */
export const resizePointer = (drag) => ({ x: drag.at.x - drag.offset.x, y: drag.at.y - drag.offset.y });

/** The new width and height, negative once dragged past the other side (getNextSingleWidthAndHeightFromPointer). @param {Box} box @param {{ shift: boolean, alt: boolean }} keys */
export function nextSize(box, handle, p, keys) {
  let width = handle.includes("e") ? p.x - box.x : handle.includes("w") ? box.x + box.width - p.x : box.width;
  let height = handle.includes("s") ? p.y - box.y : handle.includes("n") ? box.y + box.height - p.y : box.height;
  if (keys.alt) {
    width = 2 * width - box.width;
    height = 2 * height - box.height;
  }
  if (!keys.shift) return { width, height };
  const widthRatio = Math.abs(width) / (box.width || 1), heightRatio = Math.abs(height) / (box.height || 1);
  // A side handle sets the other side by the same ratio; a corner takes the larger ratio.
  if (handle.length === 1) return { width: width * heightRatio, height: height * widthRatio };
  const ratio = Math.max(widthRatio, heightRatio);
  return { width: box.width * ratio * Math.sign(width), height: box.height * ratio * Math.sign(height) };
}

/** The box of that size kept against the side or corner opposite the handle, or around the centre with alt, flipped over when the size is negative (getResizedOrigin). @param {Box} box */
export function placeBox(box, handle, size, alt) {
  const shareX = alt ? 0.5 : handle.includes("w") ? 1 : handle.includes("e") ? 0 : 0.5;
  const shareY = alt ? 0.5 : handle.includes("n") ? 1 : handle.includes("s") ? 0 : 0.5;
  const x = box.x + (box.width - size.width) * shareX, y = box.y + (box.height - size.height) * shareY;
  return { x: Math.min(x, x + size.width), y: Math.min(y, y + size.height), width: Math.abs(size.width), height: Math.abs(size.height) };
}

/** The element moved from box `from` to box `to`, its points carried along and mirrored where flipped (rescalePointsInElement). @param {{ x: boolean, y: boolean }} flip */
export function fitToBox(el, from, to, flip) {
  const scaleX = from.width ? to.width / from.width : 1, scaleY = from.height ? to.height / from.height : 1;
  const mapX = (x) => to.x + (flip.x ? from.x + from.width - x : x - from.x) * scaleX;
  const mapY = (y) => to.y + (flip.y ? from.y + from.height - y : y - from.y) * scaleY;
  if (!el.points) return { x: to.x, y: to.y, width: to.width, height: to.height };
  const x = mapX(el.x), y = mapY(el.y);
  return { x, y, width: to.width, height: to.height, points: el.points.map(([px, py]) => [mapX(el.x + px) - x, mapY(el.y + py) - y]) };
}

/** The changes from dragging a handle of one selected element: it resized, its label refitted and the arrows bound to it following. @param {ResizeDrag} drag */
export function resizeOne(elements, drag) {
  const el = elements.find((e) => e.id === drag.ids[0]);
  if (!el) return [];
  if (el.type === "text") return [drag.handle === "e" || drag.handle === "w" ? rewrapText(el, drag) : scaleText(el, drag)];
  const label = boundText(elements, el);
  const from = elementBounds(el);
  let size = nextSize(from, drag.handle, resizePointer(drag), drag);
  if (size.width === 0 || size.height === 0) return [];
  // A box with a label stops at one line of it, so it never flips.
  if (label) size = atLeastOneLine(size, label);
  const resized = { ...el, ...fitToBox(el, from, placeBox(from, drag.handle, size, drag.alt), { x: size.width < 0, y: size.height < 0 }) };
  if (!label) return [resized, ...followResize(elements, el, resized)];
  // With shift the label scales with the room it gets; else it keeps its size and wraps again.
  const fontSize = drag.shift ? Math.max(MIN_FONT_SIZE, label.fontSize * (labelMaxWidth(resized, label.fontSize) / labelMaxWidth(el, label.fontSize))) : label.fontSize;
  const fitted = fitLabelAfterResize({ ...label, fontSize }, resized, drag.handle);
  return [fitted.container, fitted.label, ...followResize(elements, el, fitted.container)];
}

// getApproxMinLineWidth and getApproxMinLineHeight: one character and one line, with the label's padding.
function atLeastOneLine(size, label) {
  const fontSize = label.fontSize ?? FONT_SIZE, padding = BOUND_TEXT_PADDING * 2;
  const width = lineWidth("W", fontSize) + padding, height = fontSize * (label.lineHeight ?? LINE_HEIGHT) + padding;
  return { width: Math.max(size.width, width), height: Math.max(size.height, height) };
}

/** A text dragged by a corner, or the top or bottom: its font scales with it, never below size 1 and never flipped. @param {ResizeDrag} drag */
function scaleText(el, drag) {
  const p = resizePointer(drag), h = drag.handle, right = el.x + el.width, bottom = el.y + el.height;
  const scaleX = h.includes("e") ? (p.x - el.x) / el.width : h.includes("w") ? (right - p.x) / el.width : 0;
  const scaleY = h.includes("s") ? (p.y - el.y) / el.height : h.includes("n") ? (bottom - p.y) / el.height : 0;
  const scale = Math.max(scaleX, scaleY, MIN_FONT_SIZE / el.fontSize);
  const box = placeBox(el, h, { width: el.width * scale, height: el.height * scale }, drag.alt);
  return { ...el, ...box, fontSize: el.fontSize * scale };
}

/** A text dragged by its left or right side: it wraps to the new width, at least a space and its padding wide, and keeps that width (autoResize false). @param {ResizeDrag} drag */
function rewrapText(el, drag) {
  const p = resizePointer(drag), fontSize = el.fontSize ?? FONT_SIZE;
  const dragged = drag.handle === "e" ? p.x - el.x : el.x + el.width - p.x;
  const width = Math.max(dragged, lineWidth(" ", fontSize) + BOUND_TEXT_PADDING * 2);
  const text = wrapText(el.originalText ?? el.text, fontSize, width);
  const x = drag.handle === "w" ? el.x + el.width - width : el.x;
  return { ...el, x, width, height: textSize(text, fontSize, el.lineHeight).height, text, autoResize: false };
}
