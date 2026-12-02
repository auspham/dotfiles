// Copy while a card post has selected text: that text wins over copying the selected elements. No herdr imports, so node can test it.

import { keyItem } from "./menu.js";

/** Writes the selected post text for a copy key and keeps the key from the element copy and from Herdr; false when there is no selection or the key is not Copy. @param {import("./main.js").default} pane @param {import("gpui-kit").KeyEvent} e @param {boolean} mac Copy is Cmd+C on a Mac, Ctrl+C elsewhere */
export function copyPostSelection(pane, e, mac, cx) {
  if (!pane.postSelection || keyItem(e, mac) !== "copy") return false;
  cx.write_to_clipboard(pane.postSelection);
  cx.stop_propagation();
  return true;
}
