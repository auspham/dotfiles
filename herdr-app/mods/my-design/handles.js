// Excalidraw's resize and point handles for a mouse (element/transformHandles.ts, resizeTest.ts and LinearElementEditor): where they sit around the selection and which one a press grabs.
// On a desktop Excalidraw draws only the four corner squares and resizes a side from a strip along the selection outline. Rotation is left out. Scene units, sized to stay the same on screen at any zoom. Pure: no herdr imports, so node can test it.

import { elementBounds, sceneBounds } from "./bounds.js";

const HANDLE_PX = 8;
// The outline sits this far outside the box (DEFAULT_TRANSFORM_HANDLE_SPACING * 2).
const OUTLINE_PX = 4;
// A side is grabbed this far either side of the outline (SIDE_RESIZING_THRESHOLD).
const SIDE_PX = 4;
// A point is grabbed this near its centre: POINT_HANDLE_SIZE and a pixel for its outline.
const POINT_GRAB_PX = 11;

/**
 * @typedef {"nw" | "ne" | "sw" | "se" | "n" | "s" | "e" | "w"} Handle
 * @typedef {import("./bounds.js").Box} Box
 * @typedef {{ box: Box, margin: number }} Frame the box the handles go around, and how far out, in screen px, the corners sit (2 around one element, 4 around several)
 * @typedef {{ kind: "resize", handle: Handle, offset: { x: number, y: number } } | { kind: "point", index: number, offset: { x: number, y: number } }} Grab
 */

export const CORNERS = ["nw", "ne", "sw", "se"];
export const SIDES = ["n", "s", "e", "w"];

// An arrow or a line, whose points are dragged instead of a box. Elbow arrows are left out: Excalidraw reroutes them as an end moves.
const isPointed = (el) => (el.type === "arrow" || el.type === "line") && el.elbowed !== true;

/** The one selected arrow or line whose points show handles, or null. */
export const pointedElement = (picked) => (picked.length === 1 && isPointed(picked[0]) && !picked[0].locked ? picked[0] : null);

/** What the resize handles go around: one shape, text, freedraw or frame, or the box around several elements; null for an arrow or line by itself. */
export function resizeFrame(picked) {
  if (picked.length > 1) return { box: sceneBounds(picked), margin: 4 };
  if (picked.length === 0 || picked[0].elbowed === true || isPointed(picked[0])) return null;
  return { box: elementBounds(picked[0]), margin: 2 };
}

/** The four corner squares (getTransformHandlesFromCoords), each centred a little outside the box's corner. @param {Frame} frame @returns {Record<string, Box>} */
export function cornerRects({ box, margin }, zoom) {
  const size = HANDLE_PX / zoom, out = (margin - 2) / zoom;
  const left = box.x - out - size, right = box.x + box.width + out, top = box.y - out - size, bottom = box.y + box.height + out;
  const rect = (x, y) => ({ x, y, width: size, height: size });
  return { nw: rect(left, top), ne: rect(right, top), sw: rect(left, bottom), se: rect(right, bottom) };
}

/** The strip along each side of the selection outline that resizes that side. @param {Frame} frame @returns {Record<string, Box>} */
export function sideRects({ box }, zoom) {
  const reach = (OUTLINE_PX + SIDE_PX) / zoom, across = (2 * SIDE_PX) / zoom;
  const x = box.x - reach, y = box.y - reach, width = box.width + 2 * reach, height = box.height + 2 * reach;
  return {
    n: { x, y, width, height: across }, s: { x, y: box.y + box.height + OUTLINE_PX / zoom - SIDE_PX / zoom, width, height: across },
    w: { x, y, width: across, height }, e: { x: box.x + box.width + OUTLINE_PX / zoom - SIDE_PX / zoom, y, width: across, height },
  };
}

const inside = (r, p) => p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;

/** The handle under a scene point, corners before sides, or null. @param {Frame} frame @returns {Handle | null} */
export function handleAt(frame, point, zoom) {
  const corners = cornerRects(frame, zoom), sides = sideRects(frame, zoom);
  return CORNERS.find((h) => inside(corners[h], point)) ?? SIDES.find((h) => inside(sides[h], point)) ?? null;
}

/** The handle's own point on a box: its corner, or the middle of its side. @param {Handle} handle */
export function handlePoint(box, handle) {
  const x = handle.includes("w") ? box.x : handle.includes("e") ? box.x + box.width : box.x + box.width / 2;
  const y = handle.includes("n") ? box.y : handle.includes("s") ? box.y + box.height : box.y + box.height / 2;
  return { x, y };
}

/** An arrow's or line's points in scene units. @returns {{ x: number, y: number }[]} */
export const absolutePoints = (el) => el.points.map(([x, y]) => ({ x: el.x + x, y: el.y + y }));

/** The index of the topmost point handle under a scene point, or -1. */
export function pointAt(el, point, zoom) {
  const points = absolutePoints(el);
  for (let i = points.length - 1; i >= 0; i--) if (Math.hypot(point.x - points[i].x, point.y - points[i].y) * zoom < POINT_GRAB_PX) return i;
  return -1;
}

/**
 * What a press with Selection grabs on the selection, before it can select or move: a point of the one selected arrow or line, else a resize handle.
 * The offset is from the handle's own point, so the drag does not jump to it (getResizeOffsetXY).
 * @param {object[]} picked the selected elements @returns {Grab | null}
 */
export function grabAt(picked, point, zoom) {
  const pointed = pointedElement(picked);
  if (pointed) {
    const index = pointAt(pointed, point, zoom);
    if (index < 0) return null;
    const at = absolutePoints(pointed)[index];
    return { kind: "point", index, offset: { x: point.x - at.x, y: point.y - at.y } };
  }
  const frame = resizeFrame(picked);
  const handle = frame && !picked.every((el) => el.locked) ? handleAt(frame, point, zoom) : null;
  if (!handle) return null;
  const at = handlePoint(frame.box, handle);
  return { kind: "resize", handle, offset: { x: point.x - at.x, y: point.y - at.y } };
}
