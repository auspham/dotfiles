// Shape math copied from Excalidraw 0.18 (scene/Shape.ts and element/bounds.ts), in scene units. Pure: no herdr imports, so node can test it.

const PROPORTIONAL_RADIUS = 0.25;
const ADAPTIVE_RADIUS = 32;
const ELBOW_CORNER = 16;

/** Excalidraw's getCornerRadius: a quarter of the side for roundness type 1 and 2; type 3 (adaptive) caps it at 32, or its own value. @param {number} side the shorter side @param {{ type: number, value: number | null } | null} roundness */
export function cornerRadius(side, roundness) {
  if (!roundness) return 0;
  if (roundness.type === 1 || roundness.type === 2) return side * PROPORTIONAL_RADIUS;
  if (roundness.type !== 3) return 0;
  const fixed = roundness.value ?? ADAPTIVE_RADIUS;
  return side <= fixed / PROPORTIONAL_RADIUS ? side * PROPORTIONAL_RADIUS : fixed;
}

/** Excalidraw's getDiamondPoints, relative to the element: top, right, bottom, left. @param {number} width @param {number} height @returns {[number, number][]} */
export function diamondPoints(width, height) {
  const midX = Math.floor(width / 2) + 1, midY = Math.floor(height / 2) + 1;
  return [[midX, 0], [width, midY], [midX, height], [0, midY]];
}

/** The dash pattern for a stroke style, or null for solid. @param {string} style @param {number} strokeWidth */
export function dashArray(style, strokeWidth) {
  if (style === "dashed") return [8, 8 + strokeWidth];
  if (style === "dotted") return [1.5, 6 + strokeWidth];
  return null;
}

/** True when a line's first and last points meet, so Excalidraw fills it. @param {[number, number][]} points */
export function isLoop(points) {
  if (points.length < 3) return false;
  const [a, b] = [points[0], points[points.length - 1]];
  return Math.hypot(a[0] - b[0], a[1] - b[1]) <= 8;
}

/**
 * Excalidraw's getArrowheadPoints for a straight last segment: the tip and the two back corners.
 * "triangle" uses Excalidraw's 15 / 25 degrees; every other head is drawn as "arrow" (25 / 20 degrees) so the direction always shows.
 * @param {[number, number][]} points @param {"start" | "end"} position @param {string} kind
 * @returns {{ tip: [number, number], left: [number, number], right: [number, number] } | null}
 */
export function arrowheadPoints(points, position, kind) {
  if (points.length < 2) return null;
  const tip = position === "end" ? points[points.length - 1] : points[0];
  const prev = position === "end" ? points[points.length - 2] : points[1];
  const length = Math.hypot(tip[0] - prev[0], tip[1] - prev[1]);
  if (length === 0) return null;
  const [size, degrees] = kind === "triangle" ? [15, 25] : [25, 20];
  const back = Math.min(size, length * 0.5);
  const base = [tip[0] - ((tip[0] - prev[0]) / length) * back, tip[1] - ((tip[1] - prev[1]) / length) * back];
  const angle = (degrees * Math.PI) / 180;
  return { tip, left: rotate(base, tip, -angle), right: rotate(base, tip, angle) };
}

function rotate([x, y], [cx, cy], angle) {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return [(x - cx) * cos - (y - cy) * sin + cx, (x - cx) * sin + (y - cy) * cos + cy];
}

/** Where an elbow arrow's rounded corner at `point` starts and ends: Excalidraw cuts min(16, half of either side) off both sides. @returns {[[number, number], [number, number]]} */
export function cornerCut(prev, point, next, corner = ELBOW_CORNER) {
  const toward = (from, to) => {
    const d = Math.hypot(to[0] - from[0], to[1] - from[1]);
    return d === 0 ? [0, 0] : [(to[0] - from[0]) / d, (to[1] - from[1]) / d];
  };
  const cut = Math.min(corner, Math.hypot(point[0] - prev[0], point[1] - prev[1]) / 2, Math.hypot(next[0] - point[0], next[1] - point[1]) / 2);
  const [bx, by] = toward(point, prev), [ax, ay] = toward(point, next);
  return [[point[0] + bx * cut, point[1] + by * cut], [point[0] + ax * cut, point[1] + ay * cut]];
}
