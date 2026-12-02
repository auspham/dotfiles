// The text being typed, drawn by the pane with the label's alignment (the textarea has none), over the textarea, which stays invisible but takes the keys. A press on it places the caret on the aligned line.

import { div } from "gpui-kit";
import { textLines } from "./draw.js";
import { caretSpot } from "./caret.js";
import { selectionRects, offsetAt } from "./selection.js";
import { toScreen } from "./view.js";
import { tint, ui } from "./theme.js";

const CARET_WIDTH = 2;

/** The lines, the selection behind them and the caret, at the text's own box. @param {import("./editing.js").EditorBox} box @param {import("gpui-base").TextareaState} input @param {import("./view.js").View} view @param {boolean} caretOn */
export function drawTyped(box, input, view, caretOn) {
  const z = view.zoom, t = box.text, p = toScreen(view, box);
  const range = input.selected_range();
  const at = (r) => div().absolute().left(r.x * z).top(r.y * z).w(r.width * z).h(r.height * z);
  const layers = selectionRects(input.value(), range, t).map((r) => at(r).bg(`${ui().selection}55`));
  layers.push(...textLines(t, z));
  // Hidden over a selection, and while the window is in the background, as the textarea's own is.
  if (caretOn && range.start === range.end && window.is_window_active()) {
    const spot = caretSpot(input.value(), range.end, t);
    layers.push(at({ x: spot.x, y: spot.y, width: CARET_WIDTH, height: spot.height }).bg(tint(t.strokeColor)));
  }
  let frame = div().absolute().left(p.x).top(p.y).w(t.width * z).h(t.height * z).children(layers);
  if ((t.opacity ?? 100) < 100) frame = frame.opacity(t.opacity / 100);
  return frame;
}

/** Moves the caret to the aligned line under a plain single press, after the textarea has put it on its own left-aligned line. @param {{ click_count: number, modifiers: { shift: boolean } }} e @param {{ x: number, y: number } | null} spot where the press was, in scene units from the box's top left */
export function placeCaret(e, spot, input, text) {
  if (!spot || e.click_count !== 1 || e.modifiers.shift) return;
  const offset = offsetAt(input.value(), spot, text);
  input.set_selected_range({ start: offset, end: offset });
}
