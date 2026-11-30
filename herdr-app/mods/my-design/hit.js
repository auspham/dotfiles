// Which elements a click or the eraser lands on, as Excalidraw's hitElement and getElementAtPosition decide. Pure: no herdr imports, so node can test it.

import { elementBounds } from "./bounds.js";
import { diamondPoints } from "./geometry.js";
import { SIZE_FACTOR } from "./freehand.js";

// Excalidraw's DEFAULT_COLLISION_THRESHOLD (2 * SIDE_RESIZING_THRESHOLD - EPSILON) and LINE_CONFIRM_THRESHOLD.
const COLLISION_PX = 8;
const LOOP_GAP = 8;
// The types Excalidraw draws a background for (hasBackground).
const BACKGROUND = ["rectangle", "ellipse", "diamond", "line", "freedraw"];

/** How near an element's outline a click hits it, in scene units (getElementHitThreshold). */
export const hitThreshold = (el, zoom) => Math.max(el.strokeWidth / 2 + 0.1, (0.85 * COLLISION_PX) / zoom);

/**
 * The ids of every element under a scene point, topmost first, each once, locked ones too. Text bound to a container answers the container.
 * A selected element hits anywhere in its box; others as hitElementItself: inside when testsInside, else only near the outline.
 * @param {import("./scene.js").Element[]} elements in file order, last on top @param {{ x: number, y: number }} point scene point @param {number} zoom @param {string[]} [selected]
 */
export function hitEvery(elements, point, zoom, selected = []) {
  const labelled = labelledIds(elements);
  const p = [point.x, point.y];
  const ids = [];
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];
    const t = hitThreshold(el, zoom);
    const inSelectionBox = selected.includes(el.id) && hasSelectionBox(el) && inBox(elementBounds(el), p, t);
    if (!inSelectionBox && !hitsItself(el, p, t, labelled)) continue;
    const container = el.containerId ? elements.find((e) => e.id === el.containerId) : null;
    const id = container ? container.id : el.id;
    if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** As hitEvery, leaving out locked elements, which a click or the eraser passes through as in Excalidraw (getElementAtPosition without includeLockedElements). */
export function hitAll(elements, point, zoom, selected = []) {
  const locked = new Set(elements.filter((el) => el.locked).map((el) => el.id));
  return hitEvery(elements, point, zoom, selected).filter((id) => !locked.has(id));
}

/**
 * The one element a press picks from `ids`, what hitAll found there: the topmost, unless others are under it and it is hit only by its selection box
 * or near its outline, when the one under it wins (getElementAtPosition tests the top again at half the threshold).
 */
export function pickHit(elements, ids, point, zoom) {
  if (ids.length < 2) return ids[0] ?? null;
  const top = elements.find((el) => el.id === ids[0]);
  return hitsItself(top, [point.x, point.y], hitThreshold(top, zoom) / 2, labelledIds(elements)) ? ids[0] : ids[1];
}

/** The id of the element a press at a scene point picks, or null. */
export const hitTest = (elements, point, zoom, selected = []) => pickHit(elements, hitAll(elements, point, zoom, selected), point, zoom);

const labelledIds = (elements) => new Set(elements.filter((el) => el.type === "text" && el.containerId).map((el) => el.containerId));

// A two-point line or arrow, or an elbow arrow, has no box of its own, so it is not hit by one (hasBoundingBox, which hitElement asks of the element alone).
function hasSelectionBox(el) {
  if (el.type !== "line" && el.type !== "arrow") return true;
  return !el.elbowed && el.points.length > 2;
}

/** Whether a click inside an element hits it (shouldTestInside): a filled shape, a labelled one, a text; a line or pen stroke only when it also closes a loop; never an arrow or frame. */
function testsInside(el, labelled) {
  if (el.type === "arrow") return false;
  const inside = (BACKGROUND.includes(el.type) && el.backgroundColor !== null) || labelled.has(el.id) || el.type === "text";
  return el.points ? inside && isLoop(el.points) : inside;
}

const isLoop = (points) => points.length >= 3 && Math.hypot(points[0][0] - points.at(-1)[0], points[0][1] - points.at(-1)[1]) <= LOOP_GAP;

function hitsItself(el, p, t, labelled) {
  const inside = testsInside(el, labelled);
  const box = elementBounds(el);
  if (el.points) {
    const points = el.points.map(([x, y]) => [el.x + x, el.y + y]);
    // A pen stroke is inked out to about half of perfect-freehand's size each side of its points.
    const near = el.type === "freedraw" ? t + (el.strokeWidth * SIZE_FACTOR) / 2 : t;
    return nearPolyline(points, p, near) || (inside && inPolygon(points, p));
  }
  // A label is hit strictly inside, as hitElementBoundText tests it.
  if (el.type === "text") return inBox(box, p, el.containerId ? 0 : t);
  if (el.type === "ellipse") return ellipseHit(el, p, t, inside);
  const corners = el.type === "diamond"
    ? diamondPoints(el.width, el.height).map(([x, y]) => [el.x + x, el.y + y])
    : [[box.x, box.y], [box.x + box.width, box.y], [box.x + box.width, box.y + box.height], [box.x, box.y + box.height]];
  if (nearPolyline([...corners, corners[0]], p, t)) return true;
  return inside && (el.type === "diamond" ? inDiamond(el, p) : inBox(box, p, 0));
}

const inBox = (b, [x, y], pad) => x >= b.x - pad && x <= b.x + b.width + pad && y >= b.y - pad && y <= b.y + b.height + pad;

function inDiamond(el, [x, y]) {
  const dx = Math.abs(x - (el.x + el.width / 2)) / (el.width / 2), dy = Math.abs(y - (el.y + el.height / 2)) / (el.height / 2);
  return dx + dy <= 1;
}

function ellipseHit(el, [x, y], near, inside) {
  const rx = el.width / 2, ry = el.height / 2;
  if (rx === 0 || ry === 0) return false;
  // Distance from the outline, approximated along the ray from the centre: exact for circles, close enough for a click.
  const r = Math.hypot((x - el.x - rx) / rx, (y - el.y - ry) / ry);
  const off = Math.abs(r - 1) * Math.min(rx, ry);
  return off <= near || (inside && r <= 1);
}

// Even-odd ray casting, the rule RoughJS fills a closed path by.
function inPolygon(points, [x, y]) {
  let isIn = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i], [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) isIn = !isIn;
  }
  return isIn;
}

/** @param {[number, number][]} points absolute @param {[number, number]} p @param {number} near */
function nearPolyline(points, p, near) {
  if (points.length === 1) return Math.hypot(p[0] - points[0][0], p[1] - points[0][1]) <= near;
  for (let i = 1; i < points.length; i++) if (segmentDistance(p, points[i - 1], points[i]) <= near) return true;
  return false;
}

function segmentDistance([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
