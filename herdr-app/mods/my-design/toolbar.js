// The pane's toolbar, drawn like Excalidraw's (sizes and colours from its stylesheets), and the note line over the drawing.

import { div, svg } from "gpui-kit";
import { TOOLS } from "./tools.js";

// svg() reads from ~/.config/herdr-app, not from this folder.
export const ICONS = "mods/my-design/icons";
export const PICKED_BG = "#e0dfff";
export const PICKED_INK = "#030064";
export const INK = "#1b1b1f";
export const HOVER_BG = "#f1f0ff";
const KEY_INK = "#b8b8b8";
const DIVIDER = "#f1f0ff";

// A 36 px button with a 16 px icon. Presses stop here, so they never select or draw on the canvas below.
export const iconButton = (id, icon, picked, onPress) => div().id(id).relative().size(36).flex().items_center().justify_center()
  .rounded(8).cursor_pointer().bg(picked ? PICKED_BG : "#ffffff").hover((el) => el.bg(picked ? PICKED_BG : HOVER_BG))
  .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); onPress(cx); })
  .child(svg(`${ICONS}/${icon}.svg`).size(16).text_color(picked ? PICKED_INK : INK));

const divider = () => div().w(1).h(24).mx(4).bg(DIVIDER);

/**
 * Lock, a divider, then a button per tool with its number key at the bottom right.
 * @param {string} tool @param {boolean} locked @param {(tool: string, cx: object) => void} pickTool @param {(cx: object) => void} toggleLock
 */
export function toolButtons(tool, locked, pickTool, toggleLock) {
  const lock = iconButton("tool-lock", locked ? "lock" : "lock-open", locked, toggleLock).tooltip("Keep selected tool active after drawing - Q");
  const tools = TOOLS.map((t) => iconButton(`tool-${t.id}`, t.id === tool ? t.picked : t.icon, t.id === tool, (cx) => pickTool(t.id, cx))
    .tooltip(`${t.label} - ${t.key.toUpperCase()}${t.number ? ` or ${t.number}` : ""}`)
    .when(t.number, (el) => el.child(div().absolute().bottom(4).right(4).text_size(10).text_color(t.id === tool ? PICKED_INK : KEY_INK).child(t.number))));
  return [lock, divider(), ...tools];
}

/** A floating white bar centred at the top of the pane holding the given buttons. */
export function drawToolbar(children) {
  // A right press here opens no menu on the canvas below.
  const bar = div().id("toolbar").flex().items_center().gap(4).p(4).rounded(8).bg("#ffffff").shadow_md()
    .on_mouse_down("right", (_e, cx) => cx.stop_propagation()).children(children);
  return div().absolute().top(16).left(0).right(0).flex().justify_center().child(bar);
}

/** The pane's cursor: grabbing while panning, an open hand for Hand, a text bar for Text, a crosshair for the drawing tools and the eraser. */
export function withCursor(el, tool, panning) {
  if (panning) return el.cursor_grabbing();
  if (tool === "hand") return el.cursor_grab();
  if (tool === "text") return el.cursor_text();
  return tool === "select" ? el : el.cursor_crosshair();
}

/** The resize cursor Excalidraw shows over a handle (getCursorForResizingElement). @param {import("./handles.js").Handle} handle */
export function withResizeCursor(el, handle) {
  if (handle === "n" || handle === "s") return el.cursor_ns_resize();
  if (handle === "e" || handle === "w") return el.cursor_ew_resize();
  return handle === "nw" || handle === "se" ? el.cursor_nwse_resize() : el.cursor_nesw_resize();
}

/** A line of text at the bottom of the pane, clear of the toolbar and the properties panel: a parse error, a missing file, or why an edit was not saved. */
export function drawNote(text, color) {
  return div().absolute().left(8).bottom(8).right(8).p(8).rounded(4).bg("#fff5f5").border(1).border_color(color)
    .text_size(12).text_color(color).child(text);
}
