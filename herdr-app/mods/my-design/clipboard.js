// Cut, Copy and Paste through the system clipboard in Excalidraw's own clipboard JSON, so a copy pastes into excalidraw.com and back. Pure: no herdr imports, so node can test it.

import { sceneBounds } from "./bounds.js";
import { copyElements, withLabels } from "./duplicate.js";
import { withoutThread } from "./threads.js";

// The types Excalidraw's clipboardContainsElements takes elements from.
const ELEMENT_TYPES = ["excalidraw", "excalidraw/clipboard", "excalidraw-api/clipboard"];

const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

/** What Copy puts on the clipboard: the selected elements and their labels as serializeAsClipboardJSON writes them, without their comment threads. The pane draws no images, so it has no files to send. */
export function clipboardText(elements, selected) {
  const copied = withLabels(elements, selected).map((el) => ({ ...el, customData: withoutThread(el.customData) }));
  return JSON.stringify({ type: "excalidraw/clipboard", elements: copied, files: {} });
}

/** The live elements a clipboard text holds, or null when it holds none. */
export function clipboardElements(text) {
  let data;
  try { data = JSON.parse(text); } catch { return null; }
  if (!isObject(data) || !ELEMENT_TYPES.includes(data.type) || !Array.isArray(data.elements)) return null;
  const elements = data.elements.filter((el) => isObject(el) && typeof el.id === "string" && el.isDeleted !== true && Number.isFinite(el.x) && Number.isFinite(el.y));
  return elements.length ? elements : null;
}

/**
 * What Paste writes: copies of the clipboard's elements with new ids, centred on the point as Excalidraw's duplicateAtSceneCoords places them (with the grid off), on top of the drawing.
 * Null when the clipboard holds no elements. @param {string | undefined} text @param {{ x: number, y: number }} at scene point
 * @returns {{ changes: object[], selected: string[] } | null} the copies, and the ones to select (not labels)
 */
export function pasteChanges(text, at) {
  const elements = typeof text === "string" ? clipboardElements(text) : null;
  if (!elements) return null;
  const box = sceneBounds(elements);
  const { copies } = copyElements(elements, at.x - box.width / 2 - box.x, at.y - box.height / 2 - box.y);
  return { changes: copies, selected: copies.filter((el) => !(el.type === "text" && el.containerId)).map((el) => el.id) };
}
