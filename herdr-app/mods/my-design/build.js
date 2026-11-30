// New elements in the pane's current style (roughness 0 always) and the size of their text. Pure: no herdr imports, so node can test it.

export const FONT_SIZE = 20;
export const LINE_HEIGHT = 1.25;
const COMIC_SHANNS = 8;

// Comic Shanns is nearly monospaced: every glyph advances 550 of its 1000 units per em except these few (read from fonts/ComicShanns-Regular.ttf).
const UNITS_PER_EM = 1000;
const ADVANCE = 550;
const OTHER_ADVANCES = new Map([
  ...[..."ìíîïĩīĭ"].map((c) => [c, 540]),
  ["λ", 543], ["Ł", 548], ["ł", 548],
  ...[..."ñńņň"].map((c) => [c, 600]),
]);

const ID_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";

/** A random 21 character id, like the ones Excalidraw makes. */
export const newId = () => Array.from({ length: 21 }, () => ID_CHARS[Math.floor(Math.random() * ID_CHARS.length)]).join("");

const randomInt = () => Math.floor(Math.random() * 2 ** 31);

/**
 * How new elements look, set from the properties panel. `edges` is Excalidraw's currentItemRoundness.
 * @typedef {{ strokeColor: string, backgroundColor: string, strokeWidth: number, strokeStyle: "solid" | "dashed" | "dotted", edges: "sharp" | "round", opacity: number }} Style
 */

/** The house style. @type {Style} */
export const DEFAULT_STYLE = { strokeColor: "#1e1e1e", backgroundColor: "transparent", strokeWidth: 2, strokeStyle: "solid", edges: "round", opacity: 100 };

/** Roundness as Excalidraw writes it for round edges: adaptive (3) for rectangles, proportional (2) for the rest; none for sharp. */
export function roundnessFor(type, edges) {
  if (edges !== "round") return null;
  return { type: type === "rectangle" ? 3 : 2 };
}

/** How wide one line of Comic Shanns is, as Excalidraw measures it. @param {string} line */
export function lineWidth(line, fontSize = FONT_SIZE) {
  // Summed in whole font units so widths come out exact.
  const units = [...line].reduce((sum, c) => sum + (OTHER_ADVANCES.get(c) ?? ADVANCE), 0);
  return (units * fontSize) / UNITS_PER_EM;
}

/** The box Excalidraw stores for text in Comic Shanns: the widest line across, one line height per line down. @param {string} text */
export function textSize(text, fontSize = FONT_SIZE, lineHeight = LINE_HEIGHT) {
  const lines = text.split("\n");
  return { width: Math.max(...lines.map((line) => lineWidth(line, fontSize))), height: lines.length * fontSize * lineHeight };
}

/** The box between two corners of a drag, whichever way it went. */
export function boxFromDrag(a, b) {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}

/** @param {Style} style */
function element(type, box, style) {
  const { strokeColor, backgroundColor, strokeWidth, strokeStyle, opacity } = style;
  return {
    id: newId(), type, x: box.x, y: box.y, width: box.width, height: box.height, angle: 0,
    strokeColor, backgroundColor, fillStyle: "solid", strokeWidth, strokeStyle,
    roughness: 0, opacity, groupIds: [], frameId: null, roundness: null, seed: randomInt(),
    version: 1, versionNonce: randomInt(), isDeleted: false, boundElements: null, updated: Date.now(), link: null, locked: false,
  };
}

// Excalidraw gives every shape the current edges; only rectangles, diamonds and lines draw them.
export function newRectangle(box, style) {
  return { ...element("rectangle", box, style), roundness: roundnessFor("rectangle", style.edges) };
}

export function newDiamond(box, style) {
  return { ...element("diamond", box, style), roundness: roundnessFor("diamond", style.edges) };
}

export function newEllipse(box, style) {
  return { ...element("ellipse", box, style), roundness: roundnessFor("ellipse", style.edges) };
}

/** Free text with its top left at the point, or, given a containerId, that container's label centred on the point. */
export function newText(point, text, style, containerId = null) {
  const { width, height } = textSize(text);
  const box = containerId
    ? { x: point.x - width / 2, y: point.y - height / 2, width, height }
    : { x: point.x, y: point.y, width, height };
  return {
    ...element("text", box, style),
    text, originalText: text, fontSize: FONT_SIZE, fontFamily: COMIC_SHANNS, lineHeight: LINE_HEIGHT,
    textAlign: containerId ? "center" : "left", verticalAlign: containerId ? "middle" : "top", containerId, autoResize: true,
  };
}

// A straight two-point arrow or line from start to end, bound to nothing.
function linear(type, start, end, style) {
  const dx = end.x - start.x, dy = end.y - start.y;
  return {
    ...element(type, { x: start.x, y: start.y, width: Math.abs(dx), height: Math.abs(dy) }, style),
    points: [[0, 0], [dx, dy]], lastCommittedPoint: null, startBinding: null, endBinding: null, startArrowhead: null, endArrowhead: null,
  };
}

/** A straight, unbound arrow from start to end with a triangle head. */
export function newArrow(start, end, style) {
  return { ...linear("arrow", start, end, style), endArrowhead: "triangle", elbowed: false };
}

/** A straight line from start to end with no heads, as Excalidraw's Line tool draws it. */
export function newLine(start, end, style) {
  return { ...linear("line", start, end, style), roundness: roundnessFor("line", style.edges) };
}

/** A pen stroke through scene points: x and y at the first point, points relative to it, pressure simulated as Excalidraw does for a mouse. @param {{ x: number, y: number }[]} points */
export function newFreedraw(points, style) {
  const [first] = points;
  const relative = points.map((p) => [p.x - first.x, p.y - first.y]);
  const xs = relative.map((p) => p[0]), ys = relative.map((p) => p[1]);
  const width = Math.max(...xs) - Math.min(...xs), height = Math.max(...ys) - Math.min(...ys);
  return {
    ...element("freedraw", { x: first.x, y: first.y, width, height }, style),
    points: relative, pressures: [], simulatePressure: true, lastCommittedPoint: relative[relative.length - 1],
  };
}
