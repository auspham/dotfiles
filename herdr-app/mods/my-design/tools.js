// The tools in Excalidraw's toolbar order, their keys, and which tool is on after a drawing ends. Pure: no herdr imports, so node can test it.

/**
 * A tool: its id, its name for the tooltip, the icon file in icons/, the icon drawn while it is picked (Excalidraw fills the closed shapes), and the keys that pick it.
 * `number` is the key shown on its button; Hand shows none, as in Excalidraw.
 * @typedef {{ id: string, label: string, icon: string, picked: string, key: string, number: string | null }} Tool
 */

/** @type {Tool[]} */
export const TOOLS = [
  { id: "hand", label: "Hand", icon: "hand", picked: "hand", key: "h", number: null },
  { id: "select", label: "Selection", icon: "selection", picked: "selection-filled", key: "v", number: "1" },
  { id: "rectangle", label: "Rectangle", icon: "rectangle", picked: "rectangle-filled", key: "r", number: "2" },
  { id: "diamond", label: "Diamond", icon: "diamond", picked: "diamond-filled", key: "d", number: "3" },
  { id: "ellipse", label: "Ellipse", icon: "ellipse", picked: "ellipse-filled", key: "o", number: "4" },
  { id: "arrow", label: "Arrow", icon: "arrow", picked: "arrow", key: "a", number: "5" },
  { id: "line", label: "Line", icon: "line", picked: "line", key: "l", number: "6" },
  { id: "freedraw", label: "Draw", icon: "pen", picked: "pen", key: "p", number: "7" },
  { id: "text", label: "Text", icon: "text", picked: "text", key: "t", number: "8" },
  { id: "eraser", label: "Eraser", icon: "eraser", picked: "eraser", key: "e", number: "0" },
];

/** Lock's key: it keeps the drawing tool on rather than picking a tool. */
const LOCK_KEY = "q";

const plain = (e) => !e.modifiers.control && !e.modifiers.platform && !e.modifiers.alt;

/** The tool a key press picks, or null: its letter or number with no Ctrl, Cmd or Alt. */
export function toolForKey(e) {
  if (!plain(e)) return null;
  return TOOLS.find((t) => t.key === e.key || t.number === e.key)?.id ?? null;
}

/** True for the key press that turns Lock on or off. */
export const isLockKey = (e) => plain(e) && e.key === LOCK_KEY;

/** The tool that is on once a shape, text or label is done: the same one when locked, and for the tools Excalidraw keeps on (pen, eraser, hand), else Selection. */
export function toolAfter(tool, locked) {
  return locked || ["freedraw", "eraser", "hand"].includes(tool) ? tool : "select";
}
