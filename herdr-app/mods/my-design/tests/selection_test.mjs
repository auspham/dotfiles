import assert from "node:assert/strict";
import { selectionRects, offsetAt } from "../selection.js";

// Every ASCII character of Comic Shanns at size 20 is 11 wide, and a line is 25 tall.
const typed = "ab\nabcd";
const text = (textAlign) => ({ text: typed, containerId: "box", fontSize: 20, lineHeight: 1.25, width: 44, textAlign });
{
  const rects = selectionRects(typed, { start: 1, end: 5 }, text("center"));
  assert.deepEqual(rects, [{ x: 22, y: 0, width: 11, height: 25 }, { x: 0, y: 25, width: 22, height: 25 }], "a selection over two centred lines covers the end of the first and the start of the second");
}
{
  const rects = selectionRects(typed, { start: 0, end: 7 }, text("right"));
  assert.deepEqual(rects, [{ x: 22, y: 0, width: 22, height: 25 }, { x: 0, y: 25, width: 44, height: 25 }], "a right-aligned selection of everything covers each whole line where it sits");
}
assert.deepEqual(selectionRects(typed, { start: 4, end: 2 }, text("left")), selectionRects(typed, { start: 2, end: 4 }, text("left")), "a backwards selection covers the same as a forward one");
assert.deepEqual(selectionRects(typed, { start: 1, end: 1 }, text("center")), [], "a caret covers nothing");
{
  assert.equal(offsetAt(typed, { x: 23, y: 5 }, text("center")), 1, "a press just right of the start of a centred short line lands before its first letter");
  assert.equal(offsetAt(typed, { x: 2, y: 5 }, text("center")), 0, "a press left of a centred line lands at its start");
  assert.equal(offsetAt(typed, { x: 35, y: 30 }, text("right")), 6, "a press near the right end of the second right-aligned line lands before its last letter");
  assert.equal(offsetAt(typed, { x: 999, y: 30 }, text("left")), 7, "a press past the end of a line lands at its end");
}
