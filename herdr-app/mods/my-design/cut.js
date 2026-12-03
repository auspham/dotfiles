// Cuts a polyline where a rectangle sits on it, so a label can show the canvas through the line. Pure: no herdr imports, so node can test it.

/** @typedef {[number, number]} Point */
/** @typedef {{ x: number, y: number, width: number, height: number }} Rect */

/** The part of segment a-b inside the rect as fractions of the segment, or null when it misses (Liang-Barsky). @param {Point} a @param {Point} b @param {Rect} r */
function insideSpan(a, b, r) {
  const d = [b[0] - a[0], b[1] - a[1]];
  const edges = [[-d[0], a[0] - r.x], [d[0], r.x + r.width - a[0]], [-d[1], a[1] - r.y], [d[1], r.y + r.height - a[1]]];
  let t0 = 0, t1 = 1;
  for (const [p, q] of edges) {
    if (p === 0) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
  }
  return t0 <= t1 ? { t0, t1 } : null;
}

const at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** The pieces of the polyline outside the rect, each with at least two points. @param {Point[]} points @param {Rect} rect @returns {Point[][]} */
export function cutPolyline(points, rect) {
  const pieces = [];
  let current = insideSpan(points[0], points[0], rect) ? [] : [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], span = insideSpan(a, b, rect);
    if (!span) { current.push(b); continue; }
    if (span.t0 > 0) pieces.push([...current, at(a, b, span.t0)]);
    current = span.t1 < 1 ? [at(a, b, span.t1), b] : [];
  }
  if (current.length >= 2) pieces.push(current);
  return pieces;
}
