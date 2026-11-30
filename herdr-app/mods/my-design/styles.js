// Copy styles and Paste styles, as Excalidraw's actionStyles does them: the first selected element and its label are remembered, and pasting gives their look to every selected element and label. Pure: no herdr imports, so node can test it.

import { boundText } from "./edit.js";
import { setLabel, setText } from "./editing.js";

const SHAPE_FIELDS = ["backgroundColor", "strokeWidth", "strokeColor", "strokeStyle", "fillStyle", "opacity", "roughness"];
// What a text takes from a copied element with no font of its own: Excalidraw's DEFAULT_FONT_SIZE, DEFAULT_FONT_FAMILY (Excalifont), DEFAULT_TEXT_ALIGN and Excalifont's line height.
const TEXT_DEFAULTS = { fontSize: 20, fontFamily: 5, textAlign: "left", lineHeight: 1.25 };
// Which types take which roundness (canApplyRoundnessTypeToElement): adaptive (3, or legacy 1) or proportional (2).
const ADAPTIVE = ["rectangle", "image", "iframe", "embeddable"];
const PROPORTIONAL = ["line", "arrow", "diamond", "stickynote"];

/** What Copy styles remembers: the first selected element in file order and its label, or null when nothing is selected. */
export function copiedStyle(elements, selected) {
  const el = elements.find((e) => selected.includes(e.id) && e.isDeleted !== true);
  if (!el) return null;
  const label = boundText(elements, el);
  return label ? [el, label] : [el];
}

function roundnessFor(source, el) {
  if (!source.roundness) return null;
  const type = source.roundness.type;
  const fits = ((type === 3 || type === 1) && ADAPTIVE.includes(el.type)) || (type === 2 && PROPORTIONAL.includes(el.type));
  if (fits) return source.roundness;
  return ADAPTIVE.includes(el.type) ? { type: 3 } : PROPORTIONAL.includes(el.type) ? { type: 2 } : null;
}

function styled(el, source) {
  const next = { ...el, roundness: roundnessFor(source, el) };
  for (const f of SHAPE_FIELDS) if (source[f] !== undefined) next[f] = source[f];
  if (el.type === "text") for (const [f, fallback] of Object.entries(TEXT_DEFAULTS)) next[f] = source[f] || fallback;
  if (el.type === "arrow" && source.type === "arrow") Object.assign(next, { startArrowhead: source.startArrowhead ?? null, endArrowhead: source.endArrowhead ?? null });
  return next;
}

/**
 * The changes Paste styles makes: each selected element and its label take the copied element's look (a label the copied label's, when there is one),
 * then texts are measured again and a box grows to hold a label that got bigger. None when nothing was copied. @param {object[] | null} copied from copiedStyle
 */
export function pasteStyleChanges(elements, selected, copied) {
  if (!copied) return [];
  const [shape, label] = copied;
  const changes = new Map();
  for (const el of elements.filter((e) => e.isDeleted !== true && (selected.includes(e.id) || selected.includes(e.containerId)))) {
    const source = el.type === "text" && el.containerId ? label : shape;
    if (source) changes.set(el.id, styled(el, source));
  }
  const current = elements.map((el) => changes.get(el.id) ?? el);
  for (const el of [...changes.values()].filter((e) => e.type === "text")) {
    const text = el.originalText ?? el.text ?? "";
    if (!text.trim()) continue;
    const container = el.containerId ? current.find((e) => e.id === el.containerId) : null;
    const fitted = container ? setLabel(current, container, text, null) : setText(current, el, text);
    for (const c of fitted) changes.set(c.id, c);
  }
  return [...changes.values()];
}
