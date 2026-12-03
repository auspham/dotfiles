// Builds the native paths for one element at a zoom, relative to its (x, y). Shapes are always clean, as Excalidraw draws roughness 0.

import { PathBuilder } from "gpui-kit";
import { freedrawPieces } from "./ribbon.js";
import { cutPolyline } from "./cut.js";
import { cornerRadius, diamondPoints, dashArray, isLoop, arrowheadPoints, cornerCut } from "./geometry.js";

/** Excalidraw's frame look: a fixed screen size whatever the zoom. */
export const FRAME = { stroke: "#bbbbbb", width: 2, radius: 8, name: "#999999", nameSize: 14, nameOffset: 3 };

/** @typedef {{ path: import("gpui-kit").Path, color: string }} Layer */

/** The fill, the stroke and any arrowheads of an element, in paint order. An arrow's line is cut out of the hole, a scene rect where its label sits. @param {import("./scene.js").Element} el @param {number} z @param {import("./cut.js").Rect | null} hole @returns {Layer[]} */
export function elementLayers(el, z, hole = null) {
  // A line needs two points to have a segment to draw.
  if (el.points && el.points.length < 2) return [];
  const layers = [];
  if (el.backgroundColor && fillable(el)) layers.push({ path: closeIfLine(outline(PathBuilder.fill(), el, z), el).build(), color: el.backgroundColor });
  if (el.type === "frame") return [...layers, { path: outline(PathBuilder.stroke(FRAME.width), el, z).build(), color: FRAME.stroke }];
  if (el.type === "freedraw") return [...layers, ...freedraw(el, z)];
  if (el.strokeWidth > 0) layers.push({ path: stroke(el, z, hole), color: el.strokeColor });
  if (el.type === "arrow") layers.push(...arrowheads(el, z));
  return layers;
}

function fillable(el) {
  if (el.type === "line" || el.type === "freedraw") return isLoop(el.points);
  return el.type === "rectangle" || el.type === "ellipse" || el.type === "diamond";
}

const closeIfLine = (b, el) => (el.points ? b.close() : b);

function stroke(el, z, hole) {
  // Excalidraw widens dashed and dotted strokes by 0.5 so they read as heavy as solid ones.
  const width = (el.strokeStyle === "solid" ? el.strokeWidth : el.strokeWidth + 0.5) * z;
  const dash = dashArray(el.strokeStyle, el.strokeWidth);
  const b = outline(PathBuilder.stroke(width), el, z, hole);
  return (dash ? b.dash_array(dash.map((d) => d * z)) : b).build();
}

/** A freedraw's pieces, each filled as Excalidraw's getSvgPathFromStroke draws its outline: a quadratic curve through the midpoints, each outline point its control, so it is smooth. */
function freedraw(el, z) {
  return freedrawPieces(el).map((chains) => {
    let b = PathBuilder.fill();
    chains.forEach((chain, c) => {
      const pts = chain.map(([x, y]) => [x * z, y * z]);
      const mid = (i) => [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2];
      b = c === 0 ? b.move_to(...mid(0)) : b.line_to(...mid(0));
      for (let i = 1; i < pts.length - 1; i++) b = b.curve_to(...mid(i), pts[i][0], pts[i][1]);
    });
    return { path: b.close().build(), color: el.strokeColor };
  });
}

function outline(b, el, z, hole = null) {
  const w = el.width * z, h = el.height * z;
  if (el.type === "rectangle") return roundedRect(b, w, h, cornerRadius(Math.min(el.width, el.height), el.roundness) * z);
  if (el.type === "frame") return roundedRect(b, w, h, Math.min(FRAME.radius, w / 2, h / 2));
  if (el.type === "ellipse") return b.move_to(0, h / 2).arc_to(w / 2, h / 2, 0, false, true, w, h / 2).arc_to(w / 2, h / 2, 0, false, true, 0, h / 2).close();
  if (el.type === "diamond") return diamond(b, el, z);
  const pieces = hole && el.type === "arrow" ? cutPolyline(el.points, hole) : [el.points];
  return pieces.reduce((path, piece) => polyline(path, piece.map(([x, y]) => [x * z, y * z]), el.elbowed ? z : 0), b);
}

function roundedRect(b, w, h, r) {
  if (r <= 0) return b.add_polygon([[0, 0], [w, 0], [w, h], [0, h]], true);
  return b.move_to(r, 0).line_to(w - r, 0).curve_to(w, r, w, 0).line_to(w, h - r).curve_to(w - r, h, w, h)
    .line_to(r, h).curve_to(0, h - r, 0, h).line_to(0, r).curve_to(r, 0, 0, 0).close();
}

/** Excalidraw's diamond, with its rounded variant: each corner cut back by a quarter of the half-diagonals and joined by a curve through the corner. */
function diamond(b, el, z) {
  const [top, right, bottom, left] = diamondPoints(el.width, el.height).map(([x, y]) => [x * z, y * z]);
  if (!el.roundness) return b.add_polygon([top, right, bottom, left], true);
  const v = cornerRadius(Math.abs(top[0] - left[0]) / z, el.roundness) * z, hr = cornerRadius(Math.abs(right[1] - top[1]) / z, el.roundness) * z;
  const through = (path, c, x, y) => path.cubic_bezier_to(x, y, c[0], c[1], c[0], c[1]);
  let path = b.move_to(top[0] + v, top[1] + hr).line_to(right[0] - v, right[1] - hr);
  path = through(path, right, right[0] - v, right[1] + hr).line_to(bottom[0] + v, bottom[1] - hr);
  path = through(path, bottom, bottom[0] - v, bottom[1] - hr).line_to(left[0] + v, left[1] + hr);
  path = through(path, left, left[0] + v, left[1] - hr).line_to(top[0] - v, top[1] + hr);
  return through(path, top, top[0] + v, top[1] + hr).close();
}

/** A polyline through the points; with elbowZoom set, each bend is rounded as Excalidraw rounds elbow arrows. */
function polyline(b, pts, elbowZoom) {
  if (pts.length === 0) return b;
  b = b.move_to(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    if (!elbowZoom || i === pts.length - 1) { b = b.line_to(pts[i][0], pts[i][1]); continue; }
    const [start, end] = cornerCut(pts[i - 1], pts[i], pts[i + 1], 16 * elbowZoom);
    b = b.line_to(start[0], start[1]).curve_to(end[0], end[1], pts[i][0], pts[i][1]);
  }
  return b;
}

function arrowheads(el, z) {
  const heads = [["start", el.startArrowhead], ["end", el.endArrowhead]].filter(([, kind]) => kind);
  return heads.flatMap(([position, kind]) => {
    const head = arrowheadPoints(el.points, position, kind);
    if (!head) return [];
    const [tip, l, r] = [head.tip, head.left, head.right].map(([x, y]) => [x * z, y * z]);
    const width = el.strokeWidth * z;
    if (kind !== "triangle") return [{ path: PathBuilder.stroke(width).add_polygon([l, tip, r], false).build(), color: el.strokeColor }];
    return [
      { path: PathBuilder.fill().add_polygon([tip, l, r], true).build(), color: el.strokeColor },
      { path: PathBuilder.stroke(width).add_polygon([tip, l, r], true).build(), color: el.strokeColor },
    ];
  });
}
