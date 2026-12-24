// What a press, a drag and a release on the canvas do: pan, select, move, resize, draw or erase. What Selection picks is decided in select.js.

import { settings } from "herdr";
import { toScene, panBy, grabPan, heldButton } from "./view.js";
import { hitTest } from "./hit.js";
import { newDrag, dragTo } from "./edit.js";
import { newErase, eraseTo, releaseChanges } from "./erase.js";
import { toolAfter } from "./tools.js";
import { openEditor, closeEditor } from "./editor.js";
import { doubleClickEditor, textToolEditor } from "./editing.js";
import { pressSelection, clickSelection, boxSelection, stillThere } from "./select.js";
import { grabAt } from "./handles.js";
import { closeCard } from "./comment.js";
import { enterGroup, withGroups } from "./group.js";
import { dragCardResize, endCardResize } from "./cardsize.js";

// Event positions and sizes come in window px; the layout is in px at zoom 1.
export const appZoom = () => Number(settings()?.zoom) || 1;
export const local = (e) => (e.local_position ? { x: e.local_position.x / appZoom(), y: e.local_position.y / appZoom() } : null);

// The gestures that change the selected elements, which stay selected.
const EDITS = ["move", "resize", "point"];

/** @param {import("./main.js").default} pane */
export function press(pane, e, cx) {
  // A card opens beside the menu that opened it, so a double-click's second press lands outside it: it leaves the card open.
  if (pane.card && e.click_count >= 2) return cx.stop_propagation();
  closeCard(pane, cx);
  pane.focus.focus();
  const at = local(e);
  if (!pane.view || !pane.scene || !at) return;
  // A press outside the textarea saves what was typed, then does what it would have done; a locked Text tool's only saves, as in Excalidraw.
  if (pane.editor) {
    closeEditor(pane, false, cx);
    if (pane.tool === "text") return;
  }
  // Hand, or Space held as in Excalidraw, pans and leaves the selection alone.
  if (pane.tool === "hand" || pane.space) {
    pane.drag = grabPan(e.position, "left");
    return cx.notify();
  }
  const p = toScene(pane.view, at);
  if (e.click_count >= 2 && pane.tool === "select" && enter(pane, p)) return cx.notify();
  const hit = hitTest(pane.scene.elements, p, pane.view.zoom);
  const editor = editorAt(pane, hit, p, e);
  // Stopped here, or the root would take the keyboard back from the textarea once this handler returns.
  if (editor) {
    cx.stop_propagation();
    // The Text tool hands over to Selection as typing starts, unless locked.
    pane.tool = toolAfter(pane.tool, pane.locked);
    return openEditor(pane, editor, cx);
  }
  // A handle on the selection is grabbed before anything under it is selected, as in Excalidraw.
  const selected = stillThere(pane.scene.elements, pane.selected);
  const grab = pane.tool === "select" ? grabAt(pane.scene.elements.filter((el) => selected.includes(el.id)), p, pane.view.zoom) : null;
  if (grab) pane.gesture = { ...newDrag(grab.kind, selected, p), ...grab, shift: e.modifiers.shift, alt: e.modifiers.alt };
  else if (pane.tool === "select") {
    const chosen = pressSelection(pane.scene.elements, selected, { point: p, zoom: pane.view.zoom, shift: e.modifiers.shift, editing: pane.editingGroup });
    pane.selected = chosen.selected;
    pane.editingGroup = chosen.editing;
    pane.gesture = { ...newDrag(chosen.kind, chosen.selected, p), press: chosen };
  } else {
    pane.selected = [];
    pane.editingGroup = null;
    pane.gesture = pane.tool === "eraser" ? newErase(pane.scene.elements, p, pane.view.zoom) : newDrag(pane.tool, [], p);
  }
  cx.notify();
}

// A double-click on a selected group goes into it and picks what it hit there, as in Excalidraw; false when it is on none.
function enter(pane, p) {
  const { elements } = pane.scene;
  const hit = hitTest(elements, p, pane.view.zoom, pane.selected);
  const group = enterGroup(elements, pane.selected, hit, pane.editingGroup);
  if (!group) return false;
  pane.editingGroup = group;
  pane.selected = withGroups(elements, [hit], group);
  return true;
}

// What a press opens for typing: the Text tool's text or label, or Selection's on a double-click; else null.
function editorAt(pane, hit, p, e) {
  const raw = pane.scene.raw;
  const noLabel = e.modifiers.control || e.modifiers.platform;
  if (pane.tool === "text") return textToolEditor(raw, hit, { point: p, zoom: pane.view.zoom, noLabel }, pane.style);
  return e.click_count >= 2 && pane.tool === "select" ? doubleClickEditor(raw, hit, p, pane.style) : null;
}

/** A middle press pans with any tool, as in Excalidraw, leaving the selection, the tool, the typing and the card as they are. @param {import("./main.js").default} pane */
export function pressMiddle(pane, e, cx) {
  if (!pane.view || pane.drag || pane.gesture) return;
  pane.drag = grabPan(e.position, "middle");
  // Stopped so the root does not take the keyboard from the textarea or the reply box; Excalidraw refocuses its textarea after the pan.
  if (pane.editor || pane.card) cx.stop_propagation();
  cx.notify();
}

/** @param {import("./main.js").default} pane */
export function move(pane, e, cx) {
  // Where Cmd or Ctrl+V pastes, as Excalidraw pastes at the last pointer position.
  pane.pointer = local(e);
  // A release outside the window sends no mouse up: the next move without the button ends the drag.
  if (pane.cardResize && e.pressed_button !== "left") return endCardResize(pane);
  if (pane.cardResize) return dragCardResize(pane, { x: e.position.x / appZoom(), y: e.position.y / appZoom() }, cx);
  if (!pane.view || (!pane.drag && !pane.gesture)) return;
  // A release outside the window sends no mouse up: the next move without the button ends the drag.
  if (e.pressed_button !== heldButton(pane.drag)) return release(pane, cx);
  const at = local(e);
  const p = at && toScene(pane.view, at);
  const g = pane.gesture;
  if (g?.kind === "eraser" && p) pane.gesture = eraseTo(pane.scene.elements, g, p, pane.view.zoom);
  else if (g && p) pane.gesture = dragTo(g, p, pane.view.zoom);
  // Shift and Alt count as they are on each move, as in Excalidraw.
  if (g?.kind === "resize") pane.gesture = { ...pane.gesture, shift: e.modifiers.shift, alt: e.modifiers.alt };
  // A selection box selects as it grows, as in Excalidraw.
  if (g?.kind === "box" && p) pane.selected = boxSelection(pane.scene.elements, g.press, g.start, p);
  if (pane.drag) {
    pane.view = panBy(pane.view, (e.position.x - pane.drag.x) / appZoom(), (e.position.y - pane.drag.y) / appZoom());
    pane.drag = { ...pane.drag, x: e.position.x, y: e.position.y };
  }
  cx.notify();
}

/** @param {import("./main.js").default} pane */
export function release(pane, cx) {
  endCardResize(pane);
  const g = pane.gesture;
  // Every left release in the window comes here, over terminals too: only one ending this pane's drag redraws.
  if (!g && !pane.drag) return;
  pane.drag = null;
  pane.gesture = null;
  const changes = g && pane.scene ? releaseChanges(pane.scene.raw, g, pane.style, pane.view.zoom) : [];
  if (changes.length) pane.doc.edit(changes, cx);
  // A click with Selection settles what it selects; a move keeps the selection it moved.
  if (g?.press && !changes.length) {
    pane.selected = clickSelection(pane.scene.elements, pane.selected, g.press);
    if (!pane.selected.length) pane.editingGroup = null;
  } else if (changes.length && !EDITS.includes(g.kind)) {
    // Back on Selection, what was drawn is selected.
    pane.tool = toolAfter(pane.tool, pane.locked);
    pane.selected = pane.tool === "select" ? [changes[0].id] : [];
  }
  cx.notify();
}
