// Typing a text or a label as Excalidraw does: what Enter, a double-click or a Text tool click opens, what saving writes, and which keys save. Pure: no herdr imports, so node can test it.

import { newText, textSize, lineWidth, LINE_HEIGHT } from "./build.js";
import { boundText, labelCentre, deleteElements, followResize } from "./edit.js";
import { fitLabel } from "./label.js";
import { wrapText } from "./wrap.js";
import { elementBounds } from "./bounds.js";
import { hitTest } from "./hit.js";

/** The types that take a label (Excalidraw's VALID_CONTAINER_TYPES). */
const CONTAINERS = ["rectangle", "diamond", "ellipse", "arrow"];
// A click this close to a box's centre, in scene units, labels the box (TEXT_TO_CENTER_SNAP_THRESHOLD).
const SNAP_TO_CENTRE = 30;
// The types Excalidraw draws a background for (hasBackground); a filled one hides what is under it from the Text tool.
const BACKGROUND = ["rectangle", "ellipse", "diamond", "line", "freedraw"];
const ALIGN_SHARE = { left: 0, center: 0.5, right: 1 };

/**
 * What is being typed: a free text (id null for a new one, whose top left goes at `at`) or the label of the container `containerId`, new or not.
 * `style` is what a new text or label gets.
 * @typedef {{ id: string | null, containerId: string | null, at: { x: number, y: number }, style: import("./build.js").Style }} Editor
 */

const find = (elements, id) => (id ? elements.find((el) => el.id === id) ?? null : null);
const isContainer = (el) => el !== null && CONTAINERS.includes(el.type);
const textEditor = (el, style) => ({ id: el.id, containerId: null, at: { x: el.x, y: el.y }, style });
const labelEditor = (container, style) => ({ id: null, containerId: container.id, at: labelCentre(container, null), style });
const newTextEditor = (at, style) => ({ id: null, containerId: null, at, style });

// The topmost element whose box holds the point, when it takes a label (getTextBindableContainerAtPosition).
function containerAt(elements, p) {
  for (let i = elements.length - 1; i >= 0; i--) {
    const b = elementBounds(elements[i]);
    if (p.x > b.x && p.x < b.x + b.width && p.y > b.y && p.y < b.y + b.height) return isContainer(elements[i]) ? elements[i] : null;
  }
  return null;
}

const nearCentre = (container, p) => {
  const c = labelCentre(container, null);
  return Math.hypot(p.x - c.x, p.y - c.y) < SNAP_TO_CENTRE;
};

/** What Enter opens on the one selected element: the text itself, or a container's label; null for the other types. */
export function enterEditor(elements, selectedId, style) {
  const el = find(elements, selectedId);
  if (el?.type === "text") return textEditor(el, style);
  return isContainer(el) ? labelEditor(el, style) : null;
}

/**
 * What a double-click with Selection opens (handleCanvasDoubleClick): the text hit; the label of the container hit, or of the one around the point when it has a label or the point is near its centre; else a new text at the point.
 * @param {string | null} hitId what hitTest found, which a filled or labelled shape answers inside and a bare unfilled one only near its outline
 */
export function doubleClickEditor(elements, hitId, point, style) {
  const hit = find(elements, hitId);
  if (hit?.type === "text") return textEditor(hit, style);
  // The first click selected what it hit, and Excalidraw then looks only at that.
  const box = hit ? (isContainer(hit) ? hit : null) : containerAt(elements, point);
  if (box && (box === hit || boundText(elements, box) || nearCentre(box, point))) return labelEditor(box, style);
  return newTextEditor(point, style);
}

/**
 * What a Text tool click opens (App.textTool's getTargetAt): the text under the point, a label included when the point is inside its text;
 * a new label for the container found at the point when it has none and the point is near its centre, unless Cmd or Ctrl is held; else a new text at the point.
 * @param {string | null} hitId what hitTest found, which answers a label's container
 * @param {{ point: { x: number, y: number }, zoom: number, noLabel: boolean }} at noLabel: Cmd or Ctrl held
 */
export function textToolEditor(elements, hitId, { point, zoom, noLabel }, style) {
  const hit = find(elements, hitId);
  if (hit?.type === "text") return textEditor(hit, style);
  const label = isContainer(hit) ? boundText(elements, hit) : null;
  if (label && strictlyInside(elementBounds(label), point)) return labelEditor(hit, style);
  const box = noLabel ? null : textContainerAt(elements, point, zoom);
  if (box && !boundText(elements, box) && nearCentre(box, point)) return labelEditor(box, style);
  return newTextEditor(point, style);
}

const strictlyInside = (b, p) => p.x > b.x && p.x < b.x + b.width && p.y > b.y && p.y < b.y + b.height;
const isOpaque = (el) => BACKGROUND.includes(el.type) && Boolean(el.backgroundColor) && el.backgroundColor !== "transparent";

/**
 * The container a Text tool click is about (getTextBindableContainerAtPosition): of the shapes whose box holds the point and the arrows hit on their line,
 * down to the first filled shape or arrow, the smallest one the point is near the centre of, else the topmost.
 */
function textContainerAt(elements, p, zoom) {
  const hits = [];
  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];
    const isArrow = el.type === "arrow";
    if (isArrow ? hitTest([el], p, zoom) !== el.id : !strictlyInside(elementBounds(el), p)) continue;
    if (isContainer(el)) hits.push({ container: el, area: isArrow ? 0 : el.width * el.height });
    if (isArrow || isOpaque(el)) break;
  }
  const centred = hits.filter((h) => nearCentre(h.container, p)).sort((a, b) => a.area - b.area);
  return (centred[0] ?? hits[0])?.container ?? null;
}

/** True for the keys that save while typing: Esc, and Cmd or Ctrl with Enter. Excalidraw has no key that cancels. */
export const savesTyping = (e) => e.key === "escape" || (e.key === "enter" && (e.modifiers.control || e.modifiers.platform));

/** Sets a container's label as Excalidraw saves it: originalText as typed, text wrapped to the container, the container grown to hold it, and a new label listed in its boundElements; arrows bound to a grown box keep their ends on it. Blank text deletes the label. */
export function setLabel(elements, container, text, style) {
  const label = boundText(elements, container);
  if (!text.trim()) return label ? deleteElements(elements, [label.id]) : [];
  // A new label joins its container's groups, as Excalidraw's does.
  const added = () => ({ ...newText({ x: 0, y: 0 }, "", style, container.id), groupIds: container.groupIds ?? [] });
  const fitted = fitLabel({ ...(label ?? added()), originalText: text }, container);
  const listed = label ? fitted.container : { ...fitted.container, boundElements: [...(container.boundElements ?? []), { type: "text", id: fitted.label.id }] };
  if (listed === container) return [fitted.label];
  const grew = fitted.container.width !== container.width || fitted.container.height !== container.height;
  return [fitted.label, listed, ...(grew ? followResize(elements, container, fitted.container) : [])];
}

/** Sets a free text to the typed text, sized to its longest line and anchored by its alignment, or wrapped to its width when it has a fixed one. Blank text deletes it. */
export function setText(elements, el, text) {
  if (!text.trim()) return deleteElements(elements, [el.id]);
  // A text given a width by a side handle keeps it and wraps to it (autoResize false).
  if (el.autoResize === false) {
    const wrapped = wrapText(text, el.fontSize, el.width);
    return [{ ...el, text: wrapped, originalText: text, height: textSize(wrapped, el.fontSize, el.lineHeight).height }];
  }
  const size = textSize(text, el.fontSize, el.lineHeight);
  const x = el.x + (el.width - size.width) * (ALIGN_SHARE[el.textAlign] ?? 0);
  return [{ ...el, text, originalText: text, x, ...size }];
}

// The text being edited as it is in the file, or null for a new one.
function editedNow(elements, editor) {
  const container = find(elements, editor.containerId);
  return container ? boundText(elements, container) : find(elements, editor.id);
}

/** True when the textarea wraps while typing: a label, or a free text with a fixed width (autoResize false). @param {Editor} editor */
export const wrapsWhileTyped = (elements, editor) => editor.containerId !== null || editedNow(elements, editor)?.autoResize === false;

/** What the textarea starts with: the text as it was typed (Excalidraw's originalText), or nothing for a new one. @param {Editor} editor */
export function startingText(elements, editor) {
  const el = editedNow(elements, editor);
  return el ? el.originalText ?? el.text : "";
}

/** The changes that save what was typed; none when it is unchanged, or when its container or text was deleted elsewhere meanwhile. @param {Editor} editor @param {string} text */
export function editChanges(elements, editor, text) {
  if (text === startingText(elements, editor)) return [];
  const container = find(elements, editor.containerId);
  if (container) return setLabel(elements, container, text, editor.style);
  const el = find(elements, editor.id);
  if (el) return setText(elements, el, text);
  if (editor.id || editor.containerId || !text.trim()) return [];
  return [newText(editor.at, text, editor.style)];
}

/** What is selected once Esc or Cmd+Enter saved: the text, or the label's container; nothing when the text was blank. @param {Editor} editor @param {object[]} changes from editChanges */
export function selectedAfter(editor, changes, text) {
  if (!text.trim()) return null;
  return editor.containerId ?? editor.id ?? changes[0]?.id ?? null;
}

/**
 * Where the textarea goes, in scene units, laid out as the typing so far would be saved, or as it is when that is unchanged or blank.
 * Like Excalidraw's it starts at the text's left and is as wide as its widest line, plus a space, since the textarea counts a line's trailing space when it wraps; a spare line below shows a new line before the redraw.
 * @param {object[]} changes from editChanges @returns {{ text: object, x: number, y: number, width: number, height: number }}
 */
export function editorBox(elements, editor, changes) {
  const container = changes.find((el) => el.id === editor.containerId) ?? find(elements, editor.containerId);
  const cleared = changes.some((el) => el.type === "text" && el.isDeleted);
  // A text cleared to nothing is deleted in the changes; it must draw empty, not as it was saved.
  const typed = changes.find((el) => el.type === "text" && !el.isDeleted) ?? (cleared ? null : editedNow(elements, editor));
  const empty = newText(editor.at, "", editor.style, container?.id ?? null);
  const text = typed ?? (container ? fitLabel({ ...empty, originalText: "" }, container).label : empty);
  return { text, x: text.x, y: text.y, width: text.width + lineWidth(" ", text.fontSize), height: text.height + text.fontSize * (text.lineHeight ?? LINE_HEIGHT) };
}
