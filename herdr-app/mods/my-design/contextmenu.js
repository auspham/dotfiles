// The right-click menu, drawn like Excalidraw's ContextMenu at the pointer in the popover colours, and what each item does. Every item that changes the drawing is one write, so one undo step.

import { div } from "gpui-kit";
import { Popup } from "gpui-base";
import { theme, window as appWindow } from "herdr";
import { toScene } from "./view.js";
import { local } from "./pointer.js";
import { deleteElements } from "./edit.js";
import { layerChanges } from "./order.js";
import { selectAll, stillThere, rightClickSelection } from "./select.js";
import { closeEditor } from "./editor.js";
import { openCard, closeCard } from "./comment.js";
import { menuItems, keyItem, SEPARATOR, LAYER_MOVES } from "./menu.js";
import { clipboardText, pasteChanges } from "./clipboard.js";
import { copiedStyle, pasteStyleChanges } from "./styles.js";
import { flipChanges } from "./flip.js";
import { duplicateChanges } from "./duplicate.js";
import { groupChanges, ungroupChanges } from "./group.js";
import { lockChanges } from "./lock.js";
import { linksOfAll } from "./links.js";
import { openInZed } from "./zed.js";
import { isDark, toggleTheme } from "./appearance.js";
import { isThemeKey } from "./theme.js";
import { isGridKey } from "./grid.js";

// Excalidraw's red for Delete, and its hover background.
const DANGER = "#f03e3e";
const DANGER_HOVER = "#fa5252";

const isMac = () => appWindow()?.platform === "macos";

/** A right press: selects what it is on as Excalidraw does and opens the element or canvas menu there. @param {import("./main.js").default} pane */
export function openMenu(pane, e, cx) {
  pane.focus.focus();
  const at = local(e);
  if (!pane.view || !pane.scene || !at || pane.gesture || pane.drag) return;
  if (pane.editor) closeEditor(pane, false, cx);
  closeCard(pane, cx);
  const p = toScene(pane.view, at);
  const where = { point: p, zoom: pane.view.zoom, editing: pane.editingGroup };
  const target = rightClickSelection(pane.scene.elements, stillThere(pane.scene.elements, pane.selected), where);
  pane.selected = target.selected;
  pane.editingGroup = target.editing;
  pane.menu = { kind: target.kind, hit: target.hit, at: p, screen: at };
  cx.notify();
}

/** Runs the item a key press asks for, and Esc closes the menu; false when the key is not one of these. Called before the tool keys, so Shift+H and Shift+V flip rather than pick Hand or Selection. @param {import("./main.js").default} pane */
export function menuKey(pane, e, cx) {
  if (pane.menu && e.key === "escape") {
    pane.menu = null;
    cx.notify();
    return true;
  }
  if (isThemeKey(e)) {
    toggleTheme();
    cx.notify();
    return true;
  }
  if (pane.scene && isGridKey(e, isMac())) {
    toggleGrid(pane, cx);
    return true;
  }
  const id = pane.scene ? keyItem(e, isMac()) : null;
  if (!id || (id !== "paste" && !pane.selected.length)) return false;
  cx.stop_propagation();
  runItem(pane, id, { at: pointerAt(pane), hit: null }, cx);
  return true;
}

// Where the pointer was last over the pane, else the middle of the pane, in scene units.
function pointerAt(pane) {
  const at = pane.pointer ?? (pane.size ? { x: pane.size.width / 2, y: pane.size.height / 2 } : { x: 0, y: 0 });
  return toScene(pane.view, at);
}

/** Does what an item says, on the selection, at the scene point the menu opened on. @param {{ at: { x: number, y: number }, hit: string | null }} target */
function runItem(pane, id, target, cx) {
  const raw = pane.scene.raw, ids = pane.selected;
  pane.menu = null;
  if (id === "copy" || id === "cut") cx.write_to_clipboard(clipboardText(raw, ids));
  if (id === "copyStyles") pane.copiedStyle = copiedStyle(raw, ids);
  if (id === "cut" || id === "delete") write(pane, deleteElements(raw, ids), [], cx);
  else if (id === "paste") paste(pane, target.at, cx);
  else if (id === "pasteStyles") write(pane, pasteStyleChanges(raw, ids, pane.copiedStyle), ids, cx);
  else if (LAYER_MOVES[id]) pane.doc.edit(layerChanges(raw, ids, LAYER_MOVES[id], pane.editingGroup), cx, { ids, move: LAYER_MOVES[id], editing: pane.editingGroup });
  else if (id === "group" || id === "ungroup") {
    const { changes, layer } = id === "group" ? groupChanges(raw, ids, pane.editingGroup) : ungroupChanges(raw, ids, pane.editingGroup);
    if (changes.length) pane.doc.edit(changes, cx, layer);
  } else if (id === "flipHorizontal" || id === "flipVertical") write(pane, flipChanges(raw, ids, id === "flipHorizontal" ? "horizontal" : "vertical"), ids, cx);
  else if (id === "duplicate") {
    const copy = duplicateChanges(raw, ids, pane.editingGroup);
    pane.doc.edit(copy.changes, cx, copy.layer);
    pane.selected = copy.selected;
  } else if (id === "lock") {
    const lock = lockChanges(raw, ids);
    write(pane, lock.changes, lock.selected, cx);
  } else if (id === "theme") toggleTheme();
  else if (id === "grid") toggleGrid(pane, cx);
  else if (id === "selectAll") Object.assign(pane, { selected: selectAll(pane.scene.elements), editingGroup: null });
  else if (id === "openInZed") openInZed(linksOfAll(pane.scene.raw.filter((el) => ids.includes(el.id))));
  else if (id === "comment") return openCard(pane, ids[0], cx);
  cx.notify();
}

function toggleGrid(pane, cx) {
  pane.doc.setGrid(!pane.scene.grid.on, cx);
  cx.notify();
}

function write(pane, changes, selected, cx) {
  pane.doc.edit(changes, cx);
  pane.selected = selected;
}

// The clipboard's elements centred on the point and selected, with Selection on, as Excalidraw pastes; a clipboard without elements pastes nothing.
function paste(pane, at, cx) {
  const pasted = pasteChanges(cx.read_from_clipboard(), at);
  if (!pasted) return;
  write(pane, pasted.changes, pasted.selected, cx);
  pane.tool = "select";
  pane.editingGroup = null;
}

/** The open menu at the right-click, or null. Presses on it stop there; one anywhere else closes it. @param {import("./main.js").default} pane */
export function drawMenu(pane) {
  const menu = pane.menu;
  if (!menu || !pane.scene) return null;
  const t = theme();
  const selected = pane.scene.raw.filter((el) => pane.selected.includes(el.id));
  const rows = menuItems(menu.kind, selected, isMac(), { dark: isDark(), editing: pane.editingGroup }).map((item, i) => (item === SEPARATOR ? separator(i, t) : row(pane, item, t)));
  const list = div().id("context-menu").flex().flex_col().py(8).min_w(152).rounded(4).border(1).border_color(t.border).bg(t.popover).shadow_md()
    .on_mouse_down_out((_e, cx) => { pane.menu = null; cx.notify(); })
    .on_mouse_down("right", (_e, cx) => cx.stop_propagation())
    .children(rows);
  return Popup.new("context-menu-anchor", div().size(0)).absolute().left(menu.screen.x).top(menu.screen.y).anchor("top_left").content(list);
}

// A label on the left and master's shortcut text, fainter, on the right; Delete in red.
function row(pane, item, t) {
  return div().id(`menu-${item.id}`).flex().items_center().justify_between().gap(20).pl(20).pr(16).py(4).whitespace_nowrap().cursor_pointer()
    .text_size(14).text_color(item.danger ? DANGER : t.foreground)
    .hover((el) => el.bg(item.danger ? DANGER_HOVER : t.accent).text_color(item.danger ? "#ffffff" : t.accent_foreground))
    .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); runItem(pane, item.id, pane.menu, cx); })
    .child(div().child(item.label))
    .child(div().text_size(11).opacity(0.6).child(item.shortcut));
}

const separator = (i, t) => div().id(`menu-separator-${i}`).h(1).my(8).bg(t.border);
