// Typing a text or a label in place, as Excalidraw's wysiwyg editor does: a bare textarea over the drawing, laid out like the text itself, placed in scene units so it follows pan and zoom.

import { div } from "gpui-kit";
import { Textarea } from "gpui-base";
import { COMIC_SHANNS } from "./draw.js";
import { toScreen } from "./view.js";
import { toolAfter } from "./tools.js";
import { startingText, editChanges, selectedAfter } from "./editing.js";
import { caretSpot } from "./caret.js";
import { tint } from "./theme.js";

// The textarea wraps about 10 px short of its right edge (measured in shots), so its box is this much wider.
const TEXTAREA_GUTTER_PX = 12;
// The caret is checked this often, so it follows arrow keys and clicks, which redraw nothing; it shows or hides after this many checks unmoved.
const CARET_CHECK_MS = 50;
const CARET_BLINK_CHECKS = 10;
const CARET_WIDTH = 2;

/** Starts typing: the textarea holds the text as typed before, all of it selected, and has the keyboard. @param {import("./main.js").default} pane @param {import("./editing.js").Editor} editor */
export function openEditor(pane, editor, cx) {
  const value = startingText(pane.scene.raw, editor);
  pane.editor = editor;
  pane.selected = [];
  // A label wraps inside its container; a free text only breaks where Enter was pressed.
  pane.input.set_soft_wrap(editor.containerId !== null);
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
  if (byKey && pane.tool === "select") pane.selected = after ? [after] : [];
  cx.notify();
}

/** The textarea at the box editorBox gives: Comic Shanns at the text's size, line height, colour and opacity, with no frame. Its own caret is all but invisible on the canvas, so it carries one in the text's colour (caret.js). Its lines are left-aligned (the textarea ignores text_center), so a centred label's shorter lines centre only once saved. Presses on it stay in it. @param {import("gpui-base").TextareaState} input @param {import("./view.js").View} view @param {boolean} caretOn */
export function drawEditor(box, input, view, caretOn) {
  const z = view.zoom, t = box.text, p = toScreen(view, box);
  let area = Textarea.new(input).size_full().text_size(t.fontSize * z).line_height(`${t.fontSize * (t.lineHeight ?? 1.25) * z}px`).text_color(tint(t.strokeColor));
  if (t.fontFamily === 8) area = area.font_family(COMIC_SHANNS);
  let frame = div().id("editor").absolute().left(p.x).top(p.y).w(box.width * z + TEXTAREA_GUTTER_PX).h(box.height * z).cursor_text()
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation());
  if ((t.opacity ?? 100) < 100) frame = frame.opacity(t.opacity / 100);
  frame = frame.child(area);
  const range = input.selected_range();
  // Hidden over a selection, and while the window is in the background, as the textarea's own is.
  if (!caretOn || range.start !== range.end || !window.is_window_active()) return frame;
  const at = caretSpot(input.value(), range.end, t);
  return frame.child(div().absolute().left(at.x * z).top(at.y * z).w(CARET_WIDTH * z).h(at.height * z).bg(tint(t.strokeColor)));
}
