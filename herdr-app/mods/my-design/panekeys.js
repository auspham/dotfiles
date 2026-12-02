// The pane's keys that Herdr's keys.json also binds. A binding runs before on_key_down, so the pane binds them again under its own key context (main.js), as TAB_BINDINGS does for Tab.
// No herdr imports, so node can test it.

import { TAB_CONTEXT } from "./switchkeys.js";
import { isFindKey, openSearch } from "./search.js";
import { copyPostSelection } from "./postcopy.js";

// On a Mac, keys.json's "terminal" section takes these; elsewhere its "terminal" and "global" sections take the Ctrl and Alt ones.
// Cmd or Ctrl+Backspace and Cmd+Alt+Arrow only match the pane's loose checks, not a key Excalidraw has, so they stay with Herdr.
const MAC_KEYS = ["cmd-f", "cmd-a", "cmd-c", "cmd-v", "cmd-left", "cmd-right", "alt-left", "alt-right", "alt-backspace"];
const OTHER_KEYS = ["ctrl-f", "ctrl-v", "ctrl-shift-z", "ctrl-left", "ctrl-right", "alt-left", "alt-right", "alt-up", "alt-down"];

/** The key event a chord like "cmd-shift-z" makes, as on_key_down would give it. @param {string} keystroke @returns {import("gpui-kit").KeyEvent} */
export function keyEvent(keystroke) {
  const parts = keystroke.split("-");
  const has = (name) => parts.slice(0, -1).includes(name);
  const modifiers = { control: has("ctrl"), platform: has("cmd"), alt: has("alt"), shift: has("shift"), function: false };
  return { key: parts[parts.length - 1], keystroke, modifiers };
}

/** The pane's own bindings on this platform, for cx.bind_keys. @param {boolean} mac @returns {import("gpui-kit").KeyBinding[]} */
export function paneBindings(mac) {
  return (mac ? MAC_KEYS : OTHER_KEYS).map((keystroke) => ({ keystroke, action: `my_design_${keystroke.replaceAll("-", "_")}`, context: TAB_CONTEXT }));
}

/** Installs this platform's bindings, apart from TAB_BINDINGS so one bad spelling cannot reject both, and answers them for the pane's on_action handlers. @param {boolean} mac */
export function bindPaneKeys(cx, mac) {
  const bindings = paneBindings(mac);
  cx.bind_keys(bindings);
  return bindings;
}

/**
 * Runs a bound key as the pane's onKey would, and Cmd or Ctrl+F opens Find. While a label, a reply or the query is typed in, the other keys go on to Herdr as before, so typing is no worse than it was.
 * @param {import("./main.js").default} pane @param {import("gpui-kit").KeyBinding} binding
 */
export function boundKey(pane, binding, cx) {
  const e = keyEvent(binding.keystroke);
  // Before the typing check: a card is open exactly while its posts can be selected.
  if (copyPostSelection(pane, e, pane.mac, cx)) return;
  const typing = pane.editor || pane.card;
  // Find waits while a label or a reply is typed, rather than reaching the terminal search, which fails here.
  if (isFindKey(e) && typing) return;
  if (typing || pane.search?.typing) return cx.propagate();
  // Kept from Herdr's binding, as switchKey keeps Tab.
  cx.stop_propagation();
  if (isFindKey(e)) openSearch(pane, cx);
  else pane.onKey(e, cx);
}
