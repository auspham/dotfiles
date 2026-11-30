// Arrows bound to shapes: drawing one between shapes, and moving a bound end when its shape moves. Works on the file's raw elements. Pure: no herdr imports, so node can test it.

import { newArrow } from "./build.js";

const BINDABLE = ["rectangle", "ellipse", "diamond"];
// How far past a shape's outline a bound arrow ends, as in the files the Excalidraw CLI writes.
const BINDING_GAP = 6;

export const centre = (el) => ({ x: el.x + el.width / 2, y: el.y + el.height / 2 });
const inBox = (el, p) => p.x >= el.x && p.x <= el.x + el.width && p.y >= el.y && p.y <= el.y + el.height;

/** The topmost rectangle, ellipse or diamond whose box holds the point, filled or not, or null. @param {object[]} elements raw, last on top */
export function shapeAt(elements, point) {
  for (let i = elements.length - 1; i >= 0; i--) {
    if (BINDABLE.includes(elements[i].type) && inBox(elements[i], point)) return elements[i];
  }
  return null;
}

/** Where the line from the shape's centre toward a point crosses the shape's outline, BINDING_GAP further out. */
export function edgePoint(shape, toward) {
  const c = centre(shape), dx = toward.x - c.x, dy = toward.y - c.y, length = Math.hypot(dx, dy);
  if (length === 0) return c;
  const rx = dx / (shape.width / 2), ry = dy / (shape.height / 2);
  // How far along (dx, dy) the outline is: 1 / the outline's norm of (rx, ry).
  const norm = shape.type === "ellipse" ? Math.hypot(rx, ry) : shape.type === "diamond" ? Math.abs(rx) + Math.abs(ry) : Math.max(Math.abs(rx), Math.abs(ry));
  return { x: c.x + dx / norm + (dx / length) * BINDING_GAP, y: c.y + dy / norm + (dy / length) * BINDING_GAP };
}

/** Excalidraw's binding: fixedPoint is the end's place relative to the shape's box, so it holds while the shape only moves. */
export function binding(shape, end) {
  if (!shape) return null;
  return { elementId: shape.id, mode: "orbit", fixedPoint: [(end.x - shape.x) / (shape.width || 1), (end.y - shape.y) / (shape.height || 1)] };
}

/** A new arrow from start to end, each end bound to the shape under it and cut back to its outline, plus those shapes listing the arrow. Ends in one shape bind nothing. */
export function createArrow(elements, start, end, style) {
  let from = shapeAt(elements, start), to = shapeAt(elements, end);
  if (from && from === to) {
    from = null;
    to = null;
  }
  const a = from ? edgePoint(from, to ? centre(to) : end) : start;
  const b = to ? edgePoint(to, from ? centre(from) : start) : end;
  const arrow = { ...newArrow(a, b, style), startBinding: binding(from, a), endBinding: binding(to, b) };
  const shapes = [from, to].filter((s) => s !== null).map((s) => ({ ...s, boundElements: [...(s.boundElements ?? []), { id: arrow.id, type: "arrow" }] }));
  return [arrow, ...shapes];
}

/** The arrow through these absolute points, with points[0] at [0, 0] and its box fitted, as Excalidraw keeps them. @param {[number, number][]} pts */
export function withPoints(arrow, pts) {
  const [x0, y0] = pts[0];
  const points = pts.map(([x, y]) => [x - x0, y - y0]);
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  return { ...arrow, x: x0, y: y0, points, width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}

/**
 * The arrow with its start or end moved by (dx, dy), as when the shape it is bound to moves.
 * An elbow arrow keeps its right angles: the next point moves across with the end, so the end segment stays straight; a one-segment elbow arrow gets a bend in the middle.
 * @param {"start" | "end"} end
 */
export function followEnd(arrow, end, dx, dy) {
  if (arrow.points.length < 2) return arrow;
  const pts = arrow.points.map(([px, py]) => [arrow.x + px, arrow.y + py]);
  const i = end === "start" ? 0 : pts.length - 1, j = end === "start" ? 1 : pts.length - 2;
  const flat = Math.abs(pts[i][1] - pts[j][1]) <= Math.abs(pts[i][0] - pts[j][0]);
  pts[i] = [pts[i][0] + dx, pts[i][1] + dy];
  if (!arrow.elbowed) return withPoints(arrow, pts);
  if (pts.length > 2) {
    pts[j] = flat ? [pts[j][0], pts[j][1] + dy] : [pts[j][0] + dx, pts[j][1]];
    return withPoints(arrow, pts);
  }
  const [a, b] = pts;
  if (flat ? a[1] === b[1] : a[0] === b[0]) return withPoints(arrow, pts);
  const mid = flat ? (a[0] + b[0]) / 2 : (a[1] + b[1]) / 2;
  return withPoints(arrow, flat ? [a, [mid, a[1]], [mid, b[1]], b] : [a, [a[0], mid], [b[0], mid], b]);
}

/** The point a fraction of the way along a polyline, by length. @param {[number, number][]} pts absolute */
export function pointAlong(pts, fraction) {
  const lengths = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  let left = fraction * lengths.reduce((sum, l) => sum + l, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i] && lengths[i] > 0) {
      const t = left / lengths[i];
      return { x: pts[i][0] + t * (pts[i + 1][0] - pts[i][0]), y: pts[i][1] + t * (pts[i + 1][1] - pts[i][1]) };
    }
    left -= lengths[i];
  }
  const last = pts[pts.length - 1];
  return { x: last[0], y: last[1] };
}
