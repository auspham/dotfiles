// Typing a text or a label in place, as Excalidraw's wysiwyg editor does: a bare textarea over the drawing, laid out like the text itself, placed in scene units so it follows pan and zoom.

import { div } from "gpui-kit";
import { Textarea } from "gpui-base";
import { COMIC_SHANNS } from "./draw.js";
import { toScreen } from "./view.js";
import { toolAfter } from "./tools.js";
import { withGroups } from "./group.js";
import { startingText, wrapsWhileTyped, editChanges, selectedAfter } from "./editing.js";
import { drawTyped, placeCaret } from "./typed.js";
import { appZoom } from "./pointer.js";

// The textarea wraps about 10 px short of its right edge (measured in shots), so its box is this much wider.
const TEXTAREA_GUTTER_PX = 12;
// The caret is checked this often, so it follows arrow keys and clicks, which redraw nothing; it shows or hides after this many checks unmoved.
const CARET_CHECK_MS = 50;
const CARET_BLINK_CHECKS = 10;

/** Starts typing: the textarea holds the text as typed before, all of it selected, and has the keyboard. @param {import("./main.js").default} pane @param {import("./editing.js").Editor} editor */
export function openEditor(pane, editor, cx) {
  const value = startingText(pane.scene.raw, editor);
  pane.editor = editor;
  pane.selected = [];
  // A label wraps inside its container and a fixed-width free text to its width; an auto-sized one only breaks where Enter was pressed.
  pane.input.set_soft_wrap(wrapsWhileTyped(pane.scene.raw, editor));
  pane.input.set_value(value);
  pane.input.set_selected_range({ start: 0, end: value.length });
  pane.input.focus();
  startCaret(pane, cx);
  cx.notify();
}

function startCaret(pane, cx) {
  pane.caret?.task.cancel();
  const caret = { on: true, range: null, checks: 0, task: null };
  caret.task = cx.timer.every(CARET_CHECK_MS, (cx) => checkCaret(caret, pane.input, cx));
  pane.caret = caret;
}

// Shown solid as soon as it moves, then blinking.
function checkCaret(caret, input, cx) {
  const range = input.selected_range();
  if (caret.range?.start !== range.start || caret.range?.end !== range.end) Object.assign(caret, { range, on: true, checks: 0 });
  else if (++caret.checks >= CARET_BLINK_CHECKS) Object.assign(caret, { on: !caret.on, checks: 0 });
  else return;
  cx.notify();
}

/** Saves what was typed and gives the keyboard back to the pane. A save by key selects the text or its container, as in Excalidraw; a press elsewhere leaves the selection to that press. */
export function closeEditor(pane, byKey, cx) {
  const editor = pane.editor;
  if (!editor || !pane.scene) return;
  pane.editor = null;
  pane.caret?.task.cancel();
  pane.caret = null;
  pane.tool = toolAfter(pane.tool, pane.locked);
  pane.focus.focus();
  const text = pane.input.value();
  const changes = editChanges(pane.scene.raw, editor, text);
  pane.doc.edit(changes, cx);
  const after = selectedAfter(editor, changes, text);
  if (byKey && pane.tool === "select") pane.selected = after ? withGroups(pane.scene.elements, [after], pane.editingGroup) : [];
  cx.notify();
}

/** The textarea at the box editorBox gives: Comic Shanns at the text's size and line height, with no frame, and fully transparent: it only takes the keys, and the pane draws the text, selection and caret itself (typed.js) so that a centred or right-aligned label shows aligned while typed, which the textarea cannot. A press on it also puts the caret on the aligned line (the textarea's own hit test is left-aligned). Its drag selection stays left-aligned. @param {import("gpui-base").TextareaState} input @param {import("./view.js").View} view @param {boolean} caretOn */
export function drawEditor(box, input, view, caretOn) {
  const z = view.zoom, t = box.text, p = toScreen(view, box);
  let area = Textarea.new(input).size_full().text_size(t.fontSize * z).line_height(`${t.fontSize * (t.lineHeight ?? 1.25) * z}px`);
  if (t.fontFamily === 8) area = area.font_family(COMIC_SHANNS);
  const frame = div().id("editor").absolute().left(p.x).top(p.y).w(box.width * z + TEXTAREA_GUTTER_PX).h(box.height * z).cursor_text().opacity(0)
    .on_mouse_down("left", (e, cx) => {
      // local_position is in window px, the layout in px at the app's zoom.
      const k = appZoom() * z;
      placeCaret(e, e.local_position && { x: e.local_position.x / k, y: e.local_position.y / k }, input, t);
      cx.stop_propagation();
    }).child(area);
  return [drawTyped(box, input, view, caretOn), frame];
}
