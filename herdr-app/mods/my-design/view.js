// The pane's pan and zoom: screen = scene * zoom + (x, y), in the pane's own px. Pure: no herdr imports, so node can test it.

/** @typedef {{ x: number, y: number, zoom: number }} View */
/** @typedef {{ x: number, y: number }} Point */

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 30;
const FIT_PADDING = 40;
// Wheel px to zoom: one mouse-wheel notch zooms by about a quarter, a trackpad smoothly.
const ZOOM_PER_PX = 0.005;

const clampZoom = (zoom) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

/** The view that centres the box in a pane of this size, never zoomed past 100% as Excalidraw's own fit does. @param {import("./bounds.js").Box | null} box @param {{ width: number, height: number }} size @returns {View} */
export function fitView(box, size) {
  if (!box) return { x: size.width / 2, y: size.height / 2, zoom: 1 };
  // A zero-wide or zero-high box divides to Infinity, and min() then takes the other side.
  const fit = Math.min((size.width - 2 * FIT_PADDING) / box.width, (size.height - 2 * FIT_PADDING) / box.height, 1);
  const zoom = clampZoom(fit);
  return { x: size.width / 2 - (box.x + box.width / 2) * zoom, y: size.height / 2 - (box.y + box.height / 2) * zoom, zoom };
}

/** @param {View} view @param {Point} p scene point @returns {Point} */
export const toScreen = (view, p) => ({ x: p.x * view.zoom + view.x, y: p.y * view.zoom + view.y });

/** @param {View} view @param {Point} p pane point @returns {Point} */
export const toScene = (view, p) => ({ x: (p.x - view.x) / view.zoom, y: (p.y - view.y) / view.zoom });

/** The view zoomed by factor, keeping the scene point under the pane point where it is. @param {View} view @param {Point} point @param {number} factor @returns {View} */
export function zoomAt(view, point, factor) {
  const zoom = clampZoom(view.zoom * factor);
  const anchor = toScene(view, point);
  return { x: point.x - anchor.x * zoom, y: point.y - anchor.y * zoom, zoom };
}

/** @param {View} view @param {number} dx @param {number} dy @returns {View} */
export const panBy = (view, dx, dy) => ({ x: view.x + dx, y: view.y + dy, zoom: view.zoom });

/** The view after a wheel turn at a pane point: zoomed around it when zooming, else panned by the delta. @param {View} view @param {Point} at @param {Point} delta pane px */
export function wheelView(view, at, delta, zooming) {
  return zooming ? zoomAt(view, at, Math.exp(delta.y * ZOOM_PER_PX)) : panBy(view, delta.x, delta.y);
}

/** The view after a pinch step at a pane point. @param {View} view @param {Point} at @param {number} delta change in scale, 0.1 is 10% larger */
export const pinchView = (view, at, delta) => zoomAt(view, at, 1 + delta);

/** A pan grabbed at a window point, held by the mouse button that started it. @typedef {{ x: number, y: number, button: string }} Pan */

/** @param {Point} position window px @param {string} button @returns {Pan} */
export const grabPan = (position, button) => ({ x: position.x, y: position.y, button });

/** The button a move must still hold to carry on: the pan's own, else left for every other drag. @param {Pan | null} pan */
export const heldButton = (pan) => pan?.button ?? "left";
