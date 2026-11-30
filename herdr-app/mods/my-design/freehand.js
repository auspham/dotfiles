// The outline Excalidraw fills for a freedraw element: perfect-freehand's getStroke at Excalidraw's settings. Pure: no herdr imports, so node can test it.
//
// Ported from perfect-freehand 1.2 (getStrokePoints, getStrokeOutlinePoints), keeping only what Excalidraw uses: no taper, round caps.
// MIT License
//
// Copyright (c) 2021 Stephen Ruiz Ltd
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

/** @typedef {[number, number]} Vec */
/** @typedef {{ point: Vec, pressure: number, vector: Vec, distance: number, runningLength: number }} StrokePoint */
/**
 * The outline in its parts: the left and right sides in stroke order, the stroke point each side point came from, and the caps.
 * Excalidraw fills left, endCap, right reversed and startCap as one polygon. A dot is all in left.
 * @typedef {{ left: Vec[], right: Vec[], leftAt: number[], rightAt: number[], startCap: Vec[], endCap: Vec[] }} Sides
 */

// Excalidraw's getFreedrawOutlinePoints: size is strokeWidth times this, and the rest of its perfect-freehand options.
export const SIZE_FACTOR = 4.25;
const THINNING = 0.6;
const SMOOTHING = 0.5;
const STREAMLINE = 0.5;
const easing = (t) => Math.sin((t * Math.PI) / 2);

// perfect-freehand's constants. FIXED_PI is a hair over PI, as there, so the caps come out the same.
const RATE_OF_PRESSURE_CHANGE = 0.275;
const FIXED_PI = Math.PI + 0.0001;
const END_NOISE_PX = 3;

const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, n) => [a[0] * n, a[1] * n];
const per = (a) => [a[1], -a[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const lerp = (a, b, t) => add(a, mul(sub(b, a), t));
const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
const unit = (a) => mul(a, 1 / Math.hypot(a[0], a[1]));

function rotateAround(p, c, angle) {
  const s = Math.sin(angle), co = Math.cos(angle), x = p[0] - c[0], y = p[1] - c[1];
  return [x * co - y * s + c[0], x * s + y * co + c[1]];
}

const radiusAt = (size, pressure) => size * easing(0.5 - THINNING * (0.5 - pressure));

function simulatedPressure(previous, distance, size) {
  const speed = Math.min(1, distance / size);
  return Math.min(1, previous + (Math.min(1, 1 - speed) - previous) * (speed * RATE_OF_PRESSURE_CHANGE));
}

/**
 * The outline of a freedraw element in its parts, relative to its (x, y), in scene units, or null when it has no points or no width.
 * @param {{ points: Vec[], pressures: number[], simulatePressure: boolean, strokeWidth: number }} el
 * @returns {Sides | null}
 */
export function freedrawSides(el) {
  const size = el.strokeWidth * SIZE_FACTOR;
  const input = el.simulatePressure ? el.points.map(([x, y]) => [x, y]) : el.points.map(([x, y], i) => [x, y, el.pressures[i]]);
  if (input.length === 0 || size <= 0) return null;
  return outline(strokePoints(input, size), size, el.simulatePressure);
}

/** The outline polygon Excalidraw fills, as perfect-freehand's getStroke returns it. @returns {Vec[]} */
export function freedrawOutline(el) {
  const s = freedrawSides(el);
  return s ? [...s.left, ...s.endCap, ...[...s.right].reverse(), ...s.startCap] : [];
}

/** perfect-freehand's getStrokePoints with last set: each point eased toward the next by the streamline, closer ones than the size at the start skipped. */
export function strokePoints(input, size) {
  const t = 0.15 + (1 - STREAMLINE) * 0.85;
  let pts = input;
  if (pts.length === 2) pts = [pts[0], ...[1, 2, 3, 4].map((i) => lerp(pts[0], pts[1], i / 4))];
  if (pts.length === 1) pts = [pts[0], [...add(pts[0], [1, 1]), ...pts[0].slice(2)]];
  const pressure = (p, fallback) => (p[2] >= 0 ? p[2] : fallback);
  let prev = { point: [pts[0][0], pts[0][1]], pressure: pressure(pts[0], 0.25), vector: [1, 1], distance: 0, runningLength: 0 };
  const out = [prev];
  let reachedSize = false, runningLength = 0;
  for (let i = 1; i < pts.length; i++) {
    const last = i === pts.length - 1;
    const point = last ? [pts[i][0], pts[i][1]] : lerp(prev.point, pts[i], t);
    if (point[0] === prev.point[0] && point[1] === prev.point[1]) continue;
    const distance = Math.hypot(point[0] - prev.point[0], point[1] - prev.point[1]);
    runningLength += distance;
    if (!last && !reachedSize) {
      if (runningLength < size) continue;
      reachedSize = true;
    }
    prev = { point, pressure: pressure(pts[i], 0.5), vector: unit(sub(prev.point, point)), distance, runningLength };
    out.push(prev);
  }
  out[0].vector = out[1]?.vector ?? [0, 0];
  return out;
}

/** perfect-freehand's getStrokeOutlinePoints with round caps and no taper. @param {StrokePoint[]} points @returns {Sides} */
function outline(points, size, simulate) {
  const { left, right, leftAt, rightAt, firstRadius, radius } = sides(points, size, simulate);
  const first = points[0].point;
  const end = points[points.length - 1];
  if (points.length === 1) {
    const start = add(first, mul(unit(per(sub(first, add(first, [1, 1])))), -(firstRadius || radius)));
    return { left: steps(13, true).map((t) => rotateAround(start, first, FIXED_PI * 2 * t)), right: [], leftAt: [], rightAt: [], startCap: [], endCap: [] };
  }
  const startCap = steps(13, true).map((t) => rotateAround(right[0], first, FIXED_PI * t));
  const capStart = add(end.point, mul(per(mul(end.vector, -1)), radius));
  const endCap = steps(29, false).map((t) => rotateAround(capStart, end.point, FIXED_PI * 3 * t));
  return { left, right, leftAt, rightAt, startCap, endCap };
}

/** t from 1/segments up to 1 (or short of it), summed as perfect-freehand sums it so the float steps match. */
function steps(segments, toOne) {
  const out = [], step = 1 / segments;
  for (let t = step; toOne ? t <= 1 : t < 1; t += step) out.push(t);
  return out;
}

/** The outline's left and right sides: each point pushed out by its pressure's radius, with a half-turn fan at a sharp corner. */
function sides(points, size, simulate) {
  const total = points[points.length - 1].runningLength, minDistance = (size * SMOOTHING) ** 2;
  const left = [], right = [], leftAt = [], rightAt = [];
  let pressure = points.slice(0, 10).reduce((acc, p) => (acc + (simulate ? simulatedPressure(acc, p.distance, size) : p.pressure)) / 2, points[0].pressure);
  let radius = radiusAt(size, points[points.length - 1].pressure), firstRadius;
  let prevVector = points[0].vector, prevLeft = points[0].point, prevRight = prevLeft, wasCorner = false;
  for (let i = 0; i < points.length; i++) {
    const { point, vector, distance, runningLength } = points[i], last = i === points.length - 1;
    if (!last && total - runningLength < END_NOISE_PX) continue;
    const p = simulate ? simulatedPressure(pressure, distance, size) : points[i].pressure;
    radius = Math.max(0.01, radiusAt(size, p));
    firstRadius ??= radius;
    const nextVector = (last ? points[i] : points[i + 1]).vector, nextDot = last ? 1 : dot(vector, nextVector);
    const nextIsCorner = nextDot < 0;
    if ((dot(vector, prevVector) < 0 && !wasCorner) || nextIsCorner) {
      const offset = mul(per(prevVector), radius);
      for (let t = 0; t <= 1; t += 1 / 13) {
        left.push(prevLeft = rotateAround(sub(point, offset), point, FIXED_PI * t));
        right.push(prevRight = rotateAround(add(point, offset), point, FIXED_PI * -t));
        leftAt.push(i);
        rightAt.push(i);
      }
      if (nextIsCorner) wasCorner = true;
      continue;
    }
    wasCorner = false;
    const offset = mul(per(last ? vector : lerp(nextVector, vector, nextDot)), radius);
    const l = sub(point, offset), r = add(point, offset), always = last || i <= 1;
    if (always || dist2(prevLeft, l) > minDistance) { left.push(prevLeft = l); leftAt.push(i); }
    if (always || dist2(prevRight, r) > minDistance) { right.push(prevRight = r); rightAt.push(i); }
    if (last) continue;
    pressure = p;
    prevVector = vector;
  }
  return { left, right, leftAt, rightAt, firstRadius, radius };
}
