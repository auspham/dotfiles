// A pane that draws an Excalidraw file natively, redraws it whenever the file changes, and lets the person draw on it. Open it with props {file: "<absolute .excalidraw path>"}.

import { View, div } from "gpui-kit";
import { TextareaState } from "gpui-base";
import { props, checking, window as appWindow } from "herdr";
import { sceneBounds } from "./bounds.js";
import { fitView, wheelView, pinchView } from "./view.js";
import { emptyCache } from "./draw.js";
import { DesignFile } from "./file.js";
import { deleteElements } from "./edit.js";
import { toolForKey, isLockKey } from "./tools.js";
import { withCursor, withResizeCursor, drawNote } from "./toolbar.js";
import { openEditor, closeEditor } from "./editor.js";
import { enterEditor, savesTyping } from "./editing.js";
import { drawLayers } from "./layers.js";
import { newOpacitySlider } from "./panel.js";
import { DEFAULT_STYLE } from "./build.js";
import { selectAll, selectWritten } from "./select.js";
import { leaveGroup } from "./group.js";
import { historyKey } from "./history.js";
import { appZoom, local, press, pressMiddle, move, release } from "./pointer.js";
import { arrowKeyAction, arrowKey, releaseModifiers } from "./arrowkeys.js";
import { switchKeyAction, switchKey, openSwitch, tabAction, TAB_CONTEXT, TAB_BINDINGS } from "./switchkeys.js";
import { openMenu, menuKey } from "./contextmenu.js";
import { newReplyBox, cardKey } from "./comment.js";
import { copyPostSelection } from "./postcopy.js";
import { bindPaneKeys, boundKey } from "./panekeys.js";
import { newQueryBox, searchKey } from "./searchbox.js";
import { isDark } from "./appearance.js";
import { setDark, tint } from "./theme.js";

// The layout frame has radius 10 and a 1px border, so the content inside it needs 9 to follow the curve.
const FRAME_INNER_RADIUS = 9;

export default class Design extends View {
  init(_props, cx) {
    const file = props()?.file;
    this.doc = typeof file === "string" && file.startsWith("/") ? new DesignFile(file) : null;
    this.view = null;
    this.size = null;
    // The ids of the selected elements, in the order they were picked.
    this.selected = [];
    // The group a double-click went into, whose elements are then picked one by one (group.js).
    this.editingGroup = null;
    // A pan in progress, a move, draw or selection box in progress, and what is being typed.
    this.drag = null;
    this.gesture = null;
    this.editor = null;
    // The flowchart nodes Cmd or Ctrl+Arrow shows until it is let go (arrowkeys.js).
    this.flowchart = null;
    // What the shape switch row remembers while Tab has it open (switchkeys.js), else null. A press on the canvas closes it, as in Excalidraw.
    this.switching = null;
    // The open right-click menu, the style Copy styles took, and where the pointer last was, for Cmd or Ctrl+V (contextmenu.js).
    this.menu = null;
    this.copiedStyle = null;
    this.pointer = null;
    // The element whose comment card is open, and its reply box (comment.js).
    this.card = null;
    // The text selected in a card post (card.js), which Cmd or Ctrl+C copies before it copies elements (postcopy.js).
    this.postSelection = null;
    // The card's grip while it is held (cardsize.js).
    this.cardResize = null;
    this.reply = newReplyBox(this);
    // Find on canvas while it is open, else null, and its query box (searchbox.js).
    this.search = null;
    this.query = newQueryBox(this);
    this.tool = "select";
    // Space held turns a drag into a pan, as in Excalidraw.
    this.space = false;
    // Lock keeps a drawing tool on after each shape, as in Excalidraw.
    this.locked = false;
    // How the next new element looks; the properties panel sets it.
    this.style = DEFAULT_STYLE;
    this.opacity = newOpacitySlider(this);
    this.cache = emptyCache();
    this.focus = cx.focus_handle();
    this.input = TextareaState.new();
    // Plain Enter is a new line; only Cmd or Ctrl+Enter (a secondary submit) saves.
    this.input.on("submit", (e, cx) => { if (e?.secondary) closeEditor(this, true, cx); });
    // Redrawn on every change, so the container grows and the box widens as the text does.
    this.input.on("change", (_e, cx) => cx.notify());
    cx.bind_keys(TAB_BINDINGS);
    this.mac = appWindow()?.platform === "macos";
    this.keys = bindPaneKeys(cx, this.mac);
    if (this.doc && !checking()) cx.spawn(async (cx) => this.doc.watch(cx));
  }

  get scene() {
    return this.doc?.scene ?? null;
  }

  onWheel(e, cx) {
    const at = local(e);
    if (!this.view || !at) return;
    const delta = { x: e.delta.x / appZoom(), y: e.delta.y / appZoom() };
    this.view = wheelView(this.view, at, delta, e.modifiers.control || e.modifiers.platform);
    cx.notify();
  }

  onPinch(e, cx) {
    if (!this.view) return;
    const at = local(e) ?? this.pointer ?? { x: this.size.width / 2, y: this.size.height / 2 };
    this.view = pinchView(this.view, at, e.delta);
    cx.notify();
  }

  onKey(e, cx) {
    if (copyPostSelection(this, e, this.mac, cx)) return;
    // While typing, keys belong to the textarea; only the ones that save reach the pane's own handling.
    if (this.editor) {
      if (savesTyping(e)) closeEditor(this, true, cx);
      return;
    }
    if ((this.card && cardKey(this, e, cx)) || (this.search && searchKey(this, e, cx))) return;
    // Before Enter opens a label, so Enter with the row open only closes it.
    const switching = this.scene && !this.flowchart ? switchKeyAction(e, openSwitch(this) !== null) : null;
    if (switching) return switchKey(this, switching, cx);
    const editor = e.key === "enter" && !e.modifiers.control && !e.modifiers.platform && this.scene && this.selected.length === 1 ? enterEditor(this.scene.raw, this.selected[0], this.style) : null;
    if (editor) {
      // So the Enter that opens the textarea is not typed into it.
      cx.stop_propagation();
      return openEditor(this, editor, cx);
    }
    // Esc only takes back the pending nodes, as in Excalidraw.
    if (e.key === "escape" && this.flowchart) {
      this.flowchart = null;
      return cx.notify();
    }
    const arrow = this.scene ? arrowKeyAction(e, this.selected.length) : null;
    if (arrow) return arrowKey(this, arrow, cx);
    // Other keys wait for the pending nodes, which hold a copy of the selected node that an edit now would undo.
    if (this.flowchart) return;
    if (menuKey(this, e, cx)) return;
    const tool = toolForKey(e);
    const step = historyKey(e, appWindow()?.platform);
    if (tool) this.pickTool(tool, cx);
    // Not during a drag, as in Excalidraw's executeHistoryAction.
    else if (step && this.scene && !this.gesture) this.undoStep(step, cx);
    else if (isLockKey(e)) this.toggleLock(cx);
    // Not while a drag is under way, as in Excalidraw.
    else if (e.key === "space" && !this.gesture) this.space = true;
    else if (e.key === "a" && (e.modifiers.control || e.modifiers.platform) && this.scene) Object.assign(this, { selected: selectAll(this.scene.elements), editingGroup: null });
    else if ((e.key === "delete" || e.key === "backspace") && this.selected.length && this.scene) {
      this.doc.edit(deleteElements(this.scene.raw, this.selected), cx);
      this.selected = [];
    } else if (e.key === "escape") Object.assign(this, leaveGroup(this.scene?.elements ?? [], this.selected, this.editingGroup));
    cx.notify();
  }

  // What undo or redo wrote back is then selected, as Excalidraw restores the selection.
  undoStep(which, cx) {
    const written = this.doc.step(which, cx);
    cx.spawn(async (cx) => {
      const ids = await written;
      if (this.scene) this.selected = selectWritten(this.scene.elements, ids, this.selected);
      if (ids.length) this.editingGroup = null;
      cx.notify();
    });
  }

  onKeyUp(e, cx) {
    releaseModifiers(this, e.modifiers, cx);
    if (e.key !== "space") return;
    this.space = false;
    cx.notify();
  }

  pickTool(tool, cx) {
    // Picking a tool while typing saves first, as the textarea losing focus does in Excalidraw.
    if (this.editor) closeEditor(this, false, cx);
    this.tool = tool;
    if (tool !== "select") {
      this.selected = [];
      this.editingGroup = null;
    }
    cx.notify();
  }

  toggleLock(cx) {
    this.locked = !this.locked;
    cx.notify();
  }

  render() {
    setDark(isDark());
    let root = div().id("root").size_full().relative().overflow_hidden().rounded_b(FRAME_INNER_RADIUS).bg(tint(this.scene?.background ?? "#ffffff"))
      .track_focus(this.focus)
      .on_size_change((size, cx) => { this.size = { width: size.width / appZoom(), height: size.height / appZoom() }; cx.notify(); })
      .on_scroll_wheel((e, cx) => this.onWheel(e, cx))
      .on_pinch((e, cx) => this.onPinch(e, cx))
      .on_mouse_down("left", (e, cx) => { this.switching = null; press(this, e, cx); })
      .on_mouse_down("right", (e, cx) => { this.switching = null; openMenu(this, e, cx); })
      .on_window_mouse_move((e, cx) => move(this, e, cx))
      .on_mouse_down("middle", (e, cx) => { this.switching = null; pressMiddle(this, e, cx); })
      .on_window_mouse_up("left", (_e, cx) => release(this, cx))
      .on_window_mouse_up("middle", (_e, cx) => { if (this.drag?.button === "middle") release(this, cx); })
      .key_context(TAB_CONTEXT)
      .on_action("my_design_tab", (_e, cx) => tabAction(this, "right", cx))
      .on_action("my_design_shift_tab", (_e, cx) => tabAction(this, "left", cx))
      .on_key_down((e, cx) => this.onKey(e, cx))
      .on_key_up((e, cx) => this.onKeyUp(e, cx))
      .on_modifiers_changed((e, cx) => releaseModifiers(this, e.modifiers, cx));
    for (const binding of this.keys) root = root.on_action(binding.action, (_e, cx) => boundKey(this, binding, cx));
    root = withCursor(root, this.space ? "hand" : this.tool, this.drag !== null);
    // The pointer leaves the handle as it drags; the cursor stays.
    if (this.gesture?.kind === "resize") root = withResizeCursor(root, this.gesture.handle);
    if (!this.doc) return root.child(drawNote("Open this pane with props {file: \"<absolute .excalidraw path>\"}.", "#495057"));
    // The drawing is fitted once, when both it and the pane's size are first known.
    if (!this.view && this.scene && this.size) this.view = fitView(sceneBounds(this.scene.elements), this.size);
    return root.children(drawLayers(this));
  }
}
