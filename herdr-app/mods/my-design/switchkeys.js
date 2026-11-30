// What Tab, Shift+Tab, Esc and Enter do with the shape switch row, as Excalidraw's keydown does with ConvertElementTypePopup, and the switch a key or a click on the row makes.
// No herdr imports, so node can test it.

import { conversionKind, nextType, remember, switchChanges } from "./convert.js";

/**
 * What a key press does with the row, or null: Tab or Shift+Tab steps forward or back, and Esc or Enter only close the row while it is open.
 * @param {import("gpui-kit").KeyEvent} e @param {boolean} open @returns {{ kind: "step", direction: "left" | "right" } | { kind: "close" } | null}
 */
export function switchKeyAction(e, open) {
  if (e.key === "tab") return { kind: "step", direction: e.modifiers.shift ? "left" : "right" };
  return open && (e.key === "escape" || e.key === "enter") ? { kind: "close" } : null;
}

// Herdr's root binds Tab and Shift+Tab to moving the keyboard, and a binding runs before on_key_down, so the pane binds them again under its own key context (main.js).
export const TAB_CONTEXT = "MyDesign";
export const TAB_BINDINGS = [
  { keystroke: "tab", action: "my_design_tab", context: TAB_CONTEXT },
  { keystroke: "shift-tab", action: "my_design_shift_tab", context: TAB_CONTEXT },
];

/** Steps the switch on a Tab action as onKey would on the key; with nothing to switch, or while typing, Tab goes on to Herdr as before. @param {import("./main.js").default} pane @param {"left" | "right"} direction */
export function tabAction(pane, direction, cx) {
  const kind = pane.scene && !pane.editor && !pane.card && !pane.flowchart ? conversionKind(pane.scene.raw, pane.selected) : null;
  if (!kind) return cx.propagate();
  switchKey(pane, { kind: "step", direction }, cx);
}

/** The row's memory while it is open, else null. An empty selection, or one of another kind, closes it, as the popup's effect does on each render. @param {import("./main.js").default} pane */
export function openSwitch(pane) {
  const kind = pane.scene ? conversionKind(pane.scene.raw, pane.selected) : null;
  if (pane.switching?.kind !== kind) pane.switching = null;
  return pane.switching;
}

/** Does what a key asks, and keeps the key from going further: the first Tab opens the row, and each Tab after it steps the selection to the next type. @param {import("./main.js").default} pane */
export function switchKey(pane, action, cx) {
  cx.stop_propagation();
  if (action.kind === "close") pane.switching = null;
  else if (openSwitch(pane)) switchTo(pane, nextType(pane.scene.raw, pane.selected, pane.switching.kind, action.direction), cx);
  else {
    const kind = pane.scene ? conversionKind(pane.scene.raw, pane.selected) : null;
    if (kind) pane.switching = remember({ kind, fontSizes: {}, linear: {} }, pane.scene.raw, pane.selected);
  }
  cx.notify();
}

/** Switches the selection to `type` in one write, so it is one undo step; the row stays open. @param {import("./main.js").default} pane @param {string} type */
export function switchTo(pane, type, cx) {
  pane.doc.edit(switchChanges(pane.scene.raw, pane.selected, pane.switching, type), cx);
  pane.switching = remember(pane.switching, pane.scene.raw, pane.selected);
  cx.notify();
}
