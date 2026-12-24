// The right-click menu's items as Excalidraw's getContextMenuItems lists them, kept to the ones the pane has, with master's labels, separators and shortcut text; and the keys that run one. Pure: no herdr imports, so node can test it.

import { linksOfAll } from "./links.js";
import { canGroup, selectedGroups } from "./group.js";

export const SEPARATOR = "separator";

// Master's order and separators; Comment is the pane's own, alone before Delete.
const ELEMENT_MENU = [
  "openInZed", SEPARATOR, "cut", "copy", "paste", SEPARATOR, "copyStyles", "pasteStyles", SEPARATOR, "group", "ungroup", SEPARATOR,
  "sendBackward", "bringForward", "sendToBack", "bringToFront", SEPARATOR,
  "flipHorizontal", "flipVertical", SEPARATOR, "duplicate", "lock", SEPARATOR, "comment", SEPARATOR, "delete",
];
const CANVAS_MENU = ["paste", SEPARATOR, "selectAll", SEPARATOR, "grid", "theme"];

const LABELS = {
  openInZed: "Open in Zed",
  cut: "Cut", copy: "Copy", paste: "Paste", copyStyles: "Copy styles", pasteStyles: "Paste styles",
  sendBackward: "Send backward", bringForward: "Bring forward", sendToBack: "Send to back", bringToFront: "Bring to front",
  flipHorizontal: "Flip horizontal", flipVertical: "Flip vertical", duplicate: "Duplicate", lock: "Lock",
  group: "Group selection", ungroup: "Ungroup selection", comment: "Comment", delete: "Delete", selectAll: "Select all", grid: "Toggle grid", theme: "Dark mode",
};

// Master's shortcutMap; Comment has none.
const SHORTCUTS = {
  cut: "CtrlOrCmd+X", copy: "CtrlOrCmd+C", paste: "CtrlOrCmd+V", copyStyles: "CtrlOrCmd+Alt+C", pasteStyles: "CtrlOrCmd+Alt+V",
  sendBackward: "CtrlOrCmd+[", bringForward: "CtrlOrCmd+]", flipHorizontal: "Shift+H", flipVertical: "Shift+V",
  group: "CtrlOrCmd+G", ungroup: "CtrlOrCmd+Shift+G", duplicate: "CtrlOrCmd+D", lock: "CtrlOrCmd+Shift+L", delete: "Delete", selectAll: "CtrlOrCmd+A", grid: "CtrlOrCmd+'", theme: "Alt+Shift+D",
};

/** The layer move each z-order item makes (order.js). @type {Record<string, import("./order.js").LayerMove>} */
export const LAYER_MOVES = { sendBackward: "backward", bringForward: "forward", sendToBack: "back", bringToFront: "front" };

/** A shortcut as master's getShortcutKey spells it in English. */
function spell(shortcut, mac) {
  return shortcut.replace(/\bAlt\b/, mac ? "Option" : "Alt").replace("CtrlOrCmd", mac ? "Cmd" : "Ctrl");
}

function shortcutOf(id, mac) {
  if (id === "sendToBack") return spell(mac ? "CtrlOrCmd+Alt+[" : "CtrlOrCmd+Shift+[", mac);
  if (id === "bringToFront") return spell(mac ? "CtrlOrCmd+Alt+]" : "CtrlOrCmd+Shift+]", mac);
  return SHORTCUTS[id] ? spell(SHORTCUTS[id], mac) : "";
}

/** @typedef {{ id: string, label: string, shortcut: string, danger: boolean }} MenuItem */

/**
 * What the menu shows: for an element, or for the canvas. Lock reads Unlock when any selected element is locked, as master's label does; Comment shows for one selected element, since a thread is on one; Open in Zed shows when a selected element has code links; a separator never leads or doubles, as ContextMenu drops them.
 * Group shows for two or more not already one group, Ungroup for a selected group. Theme reads Light mode while the pane is dark.
 * @param {"element" | "canvas"} kind @param {object[]} selected the selected raw elements @param {boolean} mac @param {{ dark?: boolean, editing?: string | null }} [now] editing: the entered group @returns {(MenuItem | typeof SEPARATOR)[]}
 */
export function menuItems(kind, selected, mac, { dark = false, editing = null } = {}) {
  const ids = kind === "element" ? ELEMENT_MENU : CANVAS_MENU;
  const items = [];
  for (const id of ids) {
    if (id === SEPARATOR) {
      if (items.length && items.at(-1) !== SEPARATOR) items.push(SEPARATOR);
      continue;
    }
    if (id === "lock" && !selected.length) continue;
    if (id === "comment" && selected.length !== 1) continue;
    if (id === "group" && !canGroup(selected, editing)) continue;
    if (id === "ungroup" && !selectedGroups(selected, editing).size) continue;
    if (id === "openInZed" && !linksOfAll(selected).length) continue;
    const label = id === "lock" && selected.some((el) => el.locked) ? "Unlock" : id === "theme" && dark ? "Light mode" : LABELS[id];
    items.push({ id, label, shortcut: shortcutOf(id, mac), danger: id === "delete" });
  }
  return items;
}

/**
 * The menu item a key press runs, or null: only the ones master has that Herdr's keys.json leaves to the pane.
 * On a Mac, Herdr's installed keys.json takes Cmd+[ and ], with Option or Shift, Cmd+D and Cmd+Shift+L, so the menu shows them but they do not run here.
 * @param {import("gpui-kit").KeyEvent} e @param {boolean} mac
 */
export function keyItem(e, mac) {
  const { control, platform, alt, shift } = e.modifiers;
  const cmd = mac ? platform : control;
  const key = e.key.toLowerCase();
  if (cmd && alt && !shift) return { c: "copyStyles", v: "pasteStyles" }[key] ?? null;
  if (cmd && !alt && key === "g") return shift ? "ungroup" : "group";
  if (cmd && !alt && !shift) return { x: "cut", c: "copy", v: "paste" }[key] ?? null;
  if (shift && !control && !platform && !alt) return { h: "flipHorizontal", v: "flipVertical" }[key] ?? null;
  return null;
}
