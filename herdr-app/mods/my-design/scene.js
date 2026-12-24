// Parses an .excalidraw file into the elements the pane draws, checking every field it reads. Pure: no herdr imports, so node can test it.

import { moveLayers, restorePlaces } from "./order.js";
import { parseGrid } from "./grid.js";

const TYPES = ["rectangle", "ellipse", "diamond", "text", "arrow", "line", "freedraw", "frame"];
const LINEAR = ["arrow", "line", "freedraw"];
const STROKE_STYLES = ["solid", "dashed", "dotted"];
const TEXT_ALIGNS = ["left", "center", "right"];
const VERTICAL_ALIGNS = ["top", "middle", "bottom"];

/**
 * @typedef {{ id: string, type: string, x: number, y: number, width: number, height: number,
 *   strokeColor: string, backgroundColor: string | null, strokeWidth: number, strokeStyle: string,
 *   opacity: number, roundness: { type: number, value: number | null } | null, version: number, versionNonce: number, locked: boolean, groupIds: string[],
 *   points?: [number, number][], pressures?: number[], simulatePressure?: boolean, startArrowhead?: string | null, endArrowhead?: string | null, elbowed?: boolean,
 *   text?: string, fontSize?: number, fontFamily?: number, textAlign?: string, verticalAlign?: string,
 *   lineHeight?: number, containerId?: string | null, name?: string | null }} Element
 * @typedef {{ raw: object[], elements: Element[], background: string, grid: import("./grid.js").Grid }} Scene raw: the file's live elements as written, for edits; elements: those the pane draws
 */

const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const finite = (v) => typeof v === "number" && Number.isFinite(v);
const num = (v, fallback) => (finite(v) ? v : fallback);
const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);
const textOr = (v, fallback) => (typeof v === "string" ? v : fallback);

/** A #rgb, #rgba, #rrggbb or #rrggbbaa color spelled in full, "transparent" as null, anything else the fallback. */
export function parseColor(v, fallback) {
  if (v === "transparent") return null;
  if (typeof v !== "string" || !/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v)) return fallback;
  if (v.length > 5) return v.toLowerCase();
  return "#" + [...v.slice(1)].map((c) => c + c).join("").toLowerCase();
}

/** The scene in a file's text, or why it cannot be read. Deleted elements and types the pane does not draw are left out. @param {string} text @returns {{ scene: Scene, error: null } | { scene: null, error: string }} */
export function parseScene(text) {
  let doc;
  try { doc = JSON.parse(text); } catch (e) { return { scene: null, error: `Not valid JSON: ${e instanceof Error ? e.message : e}` }; }
  if (!isObject(doc) || !Array.isArray(doc.elements)) return { scene: null, error: "Not an Excalidraw file: it has no elements list" };
  const raw = doc.elements.filter((el) => isObject(el) && typeof el.id === "string" && el.isDeleted !== true);
  const elements = raw.map(parseElement).filter((el) => el !== null);
  const appState = isObject(doc.appState) ? doc.appState : {};
  return { scene: { raw, elements, background: parseColor(appState.viewBackgroundColor, "#ffffff") ?? "#ffffff", grid: parseGrid(appState) }, error: null };
}

/**
 * The scene with changed raw elements merged in by id: new ones go on top and deleted ones go; then any layer move.
 * Unchanged elements keep their parsed objects, so the drawing cache keeps their paths.
 * @param {Scene} scene @param {object[]} changed @param {import("./order.js").Layer | null} layer @returns {Scene}
 */
export function applyChanges(scene, changed, layer = null) {
  const byId = new Map(changed.map((el) => [el.id, el]));
  const known = new Set(scene.raw.map((el) => el.id));
  const merged = [...scene.raw.map((el) => byId.get(el.id) ?? el), ...changed.filter((el) => !known.has(el.id))];
  const live = merged.filter((el) => el.isDeleted !== true);
  // A move steps the elements; a layer with places puts each right after the element it names, as Duplicate does.
  const raw = !layer ? live : layer.move ? moveLayers(live, layer.ids, layer.move, layer.editing) : restorePlaces(live, layer.ids, layer.places);
  const parsed = new Map(scene.elements.map((el) => [el.id, el]));
  const elements = raw.map((el) => (byId.has(el.id) ? parseElement(el) : parsed.get(el.id) ?? null)).filter((el) => el !== null);
  return { ...scene, raw, elements };
}

/**
 * The next scene with each element whose raw JSON is unchanged since the previous scene swapped for the previous parsed object, so the drawing cache keeps its paths across a reload.
 * @param {Scene | null} previous @param {Scene} next @returns {Scene}
 */
export function reuseElements(previous, next) {
  if (!previous) return next;
  const before = new Map(previous.raw.map((raw) => [raw.id, JSON.stringify(raw)]));
  const parsed = new Map(previous.elements.map((el) => [el.id, el]));
  const raws = new Map(next.raw.map((raw) => [raw.id, raw]));
  const elements = next.elements.map((el) => (before.get(el.id) === JSON.stringify(raws.get(el.id)) ? parsed.get(el.id) ?? el : el));
  return { ...next, elements };
}

/** One element, or null when it is deleted, of a type the pane does not draw, or has no id or position. @returns {Element | null} */
export function parseElement(raw) {
  if (!isObject(raw) || raw.isDeleted === true || !TYPES.includes(raw.type)) return null;
  if (typeof raw.id !== "string" || !finite(raw.x) || !finite(raw.y)) return null;
  const el = {
    id: raw.id, type: raw.type, x: raw.x, y: raw.y,
    width: Math.abs(num(raw.width, 0)), height: Math.abs(num(raw.height, 0)),
    strokeColor: parseColor(raw.strokeColor, "#1e1e1e") ?? "#00000000",
    backgroundColor: parseColor(raw.backgroundColor, null),
    strokeWidth: Math.max(0, num(raw.strokeWidth, 2)),
    strokeStyle: oneOf(raw.strokeStyle, STROKE_STYLES, "solid"),
    opacity: Math.min(100, Math.max(0, num(raw.opacity, 100))),
    roundness: parseRoundness(raw.roundness),
    version: num(raw.version, 1), versionNonce: num(raw.versionNonce, 0), locked: raw.locked === true,
    groupIds: Array.isArray(raw.groupIds) ? raw.groupIds.filter((id) => typeof id === "string") : [],
  };
  if (el.type === "freedraw") return { ...el, ...parseFreedraw(raw) };
  if (LINEAR.includes(el.type)) return { ...el, ...parseLinear(raw) };
  if (el.type === "text") return { ...el, ...parseText(raw) };
  if (el.type === "frame") return { ...el, name: textOr(raw.name, null) };
  return el;
}

function parseRoundness(v) {
  if (!isObject(v) || !finite(v.type)) return null;
  return { type: v.type, value: finite(v.value) ? v.value : null };
}

function parseLinear(raw) {
  const points = Array.isArray(raw.points) ? raw.points.filter((p) => Array.isArray(p) && finite(p[0]) && finite(p[1])).map((p) => [p[0], p[1]]) : [];
  const head = (v) => (typeof v === "string" ? v : null);
  return { points, startArrowhead: head(raw.startArrowhead), endArrowhead: head(raw.endArrowhead), elbowed: raw.elbowed === true };
}

// Pressures are kept beside their points, so dropping a bad point keeps the rest in step. simulatePressure is truthy-tested, as Excalidraw does.
function parseFreedraw(raw) {
  const given = Array.isArray(raw.points) ? raw.points : [];
  const kept = given.map((p, i) => [p, raw.pressures?.[i]]).filter(([p]) => Array.isArray(p) && finite(p[0]) && finite(p[1]));
  return {
    points: kept.map(([p]) => [p[0], p[1]]), pressures: kept.map(([, pressure]) => num(pressure, 0.5)),
    simulatePressure: Boolean(raw.simulatePressure), startArrowhead: null, endArrowhead: null, elbowed: false,
  };
}

function parseText(raw) {
  return {
    text: textOr(raw.text, ""),
    fontSize: Math.max(1, num(raw.fontSize, 20)),
    fontFamily: num(raw.fontFamily, 1),
    textAlign: oneOf(raw.textAlign, TEXT_ALIGNS, "left"),
    verticalAlign: oneOf(raw.verticalAlign, VERTICAL_ALIGNS, "top"),
    lineHeight: Math.max(0.1, num(raw.lineHeight, 1.25)),
    containerId: textOr(raw.containerId, null),
  };
}

/** True when a watch's changed paths include the file, or the watched folder itself (which means everything may have changed). @param {string[]} paths @param {string} file */
export function touchesFile(paths, file) {
  const name = file.slice(file.lastIndexOf("/") + 1);
  const dir = file.slice(0, file.lastIndexOf("/"));
  const dirName = dir.slice(dir.lastIndexOf("/") + 1);
  // Compared by name: macOS can report /private/tmp for a file opened as /tmp.
  return paths.some((p) => p.endsWith("/" + name) || p === dir || p.endsWith("/" + dirName));
}
