// Draws a parsed scene as one layer of native elements, placed by the pane's pan and zoom.

import { div } from "gpui-kit";
import { elementLayers, FRAME } from "./paths.js";
import { cornerRects, sideRects, CORNERS, SIDES } from "./handles.js";
import { withResizeCursor } from "./toolbar.js";
import { tint, ui } from "./theme.js";

/** Excalidraw's fontFamily 8, bundled in fonts/ under this family name. Other families use Herdr's UI font. */
export const COMIC_SHANNS = "Comic Shanns Regular";
const SELECTION_PAD = 4;
const LABEL_GAP = 4;
// Excalidraw's point handle: a 10 px circle, white at 90%, outlined in #5e5ad8.
const POINT_SIZE = 10;
const VERTICAL_SHARE = { top: 0, middle: 0.5, bottom: 1 };

/**
 * Built paths by element id at one zoom, kept on the view: panning moves only the layer, and an element's paths are rebuilt only when its parsed object changes, so a drag rebuilds just what it moves.
 * @typedef {{ zoom: number, layers: Map<string, { el: object, key: string, layers: import("./paths.js").Layer[] }> }} PathCache
 */

/** @returns {PathCache} */
export const emptyCache = () => ({ zoom: 0, layers: new Map() });

/** Every element of the scene inside one layer at the view's pan. @param {import("./scene.js").Scene} scene @param {import("./view.js").View} view @param {PathCache} cache */
export function drawScene(scene, view, cache) {
  // Only this frame's elements are kept, so deleted and draft elements do not pile up.
  const previous = cache.zoom === view.zoom ? cache.layers : new Map();
  Object.assign(cache, { zoom: view.zoom, layers: new Map() });
  const labels = new Map(scene.elements.filter((el) => el.type === "text" && el.containerId).map((el) => [el.containerId, el]));
  return div().absolute().left(view.x).top(view.y).children(scene.elements.map((el) => {
    const hole = el.type === "arrow" && labels.has(el.id) ? labelHole(el, labels.get(el.id)) : null;
    const key = hole ? `${hole.x},${hole.y},${hole.width},${hole.height}` : "";
    const kept = previous.get(el.id);
    // A label that moves or resizes changes where the arrow is cut, though the arrow itself is the same object.
    const layers = el.type === "text" ? [] : kept?.el === el && kept.key === key ? kept.layers : elementLayers(el, view.zoom, hole);
    cache.layers.set(el.id, { el, key, layers });
    return drawElement(el, view.zoom, layers);
  }));
}

/** The label's box plus a little room, in the arrow's own coordinates, where its line is cut away. */
function labelHole(arrow, label) {
  return { x: label.x - arrow.x - LABEL_GAP, y: label.y - arrow.y - LABEL_GAP, width: label.width + 2 * LABEL_GAP, height: label.height + 2 * LABEL_GAP };
}

function drawElement(el, z, layers) {
  let box = div().absolute().left(el.x * z).top(el.y * z).w(Math.max(1, el.width * z)).h(Math.max(1, el.height * z));
  if (el.opacity < 100) box = box.opacity(el.opacity / 100);
  if (el.type === "text") return box.children(textLines(el, z));
  // Paths may reach outside the box (points left of x, arrowheads, strokes): GPUI paints them anyway.
  const painted = layers.map((layer) => window.paint_path(layer.path, tint(layer.color)).absolute().left(0).top(0).size_full());
  return box.children(el.type === "frame" ? [...painted, frameName(el, z)] : painted);
}

/** One row per line, placed in the element's box by textAlign and verticalAlign as Excalidraw lays them out. */
export function textLines(el, z) {
  const lines = el.text.split("\n");
  const lineHeight = el.fontSize * el.lineHeight;
  const top = VERTICAL_SHARE[el.verticalAlign] * (el.height - lines.length * lineHeight);
  return lines.map((line, i) => {
    let row = div().absolute().left(0).top((top + i * lineHeight) * z).w(el.width * z).h(lineHeight * z)
      .whitespace_nowrap().text_size(el.fontSize * z).line_height(`${lineHeight * z}px`).text_color(tint(el.strokeColor));
    if (el.fontFamily === 8) row = row.font_family(COMIC_SHANNS);
    if (el.textAlign === "center") row = row.text_center();
    if (el.textAlign === "right") row = row.text_right();
    return row.child(line);
  });
}

function frameName(el, z) {
  const height = FRAME.nameSize * 1.25;
  return div().absolute().left(0).top(-(height + FRAME.nameOffset)).w(Math.max(1, el.width * z)).h(height)
    .text_size(FRAME.nameSize).line_height(`${height}px`).text_color(ui().frameName).truncate().child(el.name ?? "Frame");
}

/** An outline a few px outside a scene box at any zoom: solid around each selected element, dashed around a whole multi-selection, as Excalidraw draws them. @param {import("./bounds.js").Box} b @param {import("./view.js").View} view */
export function drawSelection(b, view, dashed) {
  const z = view.zoom;
  const w = b.width * z + 2 * SELECTION_PAD, h = b.height * z + 2 * SELECTION_PAD;
  const outline = div().absolute().left(view.x + b.x * z - SELECTION_PAD).top(view.y + b.y * z - SELECTION_PAD).w(w).h(h)
    .border(1).border_color(ui().selection);
  return dashed ? outline.border_dashed() : outline.rounded(2);
}

/** The box dragged out over empty canvas, from scene point a to b: Excalidraw's faint blue fill in a thin outline. @param {import("./view.js").View} view */
export function drawSelectionBox(a, b, view) {
  const z = view.zoom;
  return div().absolute().left(view.x + Math.min(a.x, b.x) * z).top(view.y + Math.min(a.y, b.y) * z)
    .w(Math.abs(b.x - a.x) * z).h(Math.abs(b.y - a.y) * z).bg(ui().box).border(1).border_color(ui().selection);
}

/**
 * The resize handles around a selection: Excalidraw's white squares with a 1 px outline in the selection colour and 2 px corners, and over each side an unseen strip that shows the side's resize cursor.
 * @param {import("./handles.js").Frame} frame @param {import("./view.js").View} view
 */
export function drawHandles(frame, view) {
  const z = view.zoom, corners = cornerRects(frame, z), sides = sideRects(frame, z);
  const place = (r) => div().absolute().left(view.x + r.x * z).top(view.y + r.y * z).w(r.width * z).h(r.height * z);
  // Sides first, so a corner is on top where they meet, as the press checks corners first.
  const strips = SIDES.map((h) => withResizeCursor(place(sides[h]), h));
  const squares = CORNERS.map((h) => withResizeCursor(place(corners[h]).bg(ui().handle).border(1).border_color(ui().selection).rounded(2), h));
  return [...strips, ...squares];
}

/** A handle on each point of an arrow or line, the same size at any zoom. @param {{ x: number, y: number }[]} points scene points @param {import("./view.js").View} view */
export function drawPointHandles(points, view) {
  return points.map((p) => div().absolute().left(view.x + p.x * view.zoom - POINT_SIZE / 2).top(view.y + p.y * view.zoom - POINT_SIZE / 2)
    .size(POINT_SIZE).rounded_full().bg(ui().point).border(1).border_color(ui().pointInk).cursor_pointer());
}
