import assert from "node:assert/strict";
import { caretSpot, lineOffset } from "../caret.js";
import { wrapText } from "../wrap.js";

// Every ASCII character of Comic Shanns at size 20 is 11 wide, and a line is 25 tall.
const label = (typed, maxWidth) => ({ text: wrapText(typed, 20, maxWidth), containerId: "box", fontSize: 20, lineHeight: 1.25 });
{
  const typed = "Handle the request";
  const text = label(typed, 90);
  assert.equal(text.text, "Handle\nthe\nrequest");
  assert.deepEqual(caretSpot(typed, 0, text), { x: 0, y: 0, height: 25 }, "at the start the caret is at the label's top left, a line tall");
  assert.deepEqual(caretSpot(typed, 6, text), { x: 66, y: 0, height: 25 }, "before the space at a wrap the caret ends the first line");
  assert.deepEqual(caretSpot(typed, 7, text), { x: 0, y: 25, height: 25 }, "after the space the wrap dropped the caret starts the next line");
  assert.deepEqual(caretSpot(typed, 9, text), { x: 22, y: 25, height: 25 }, "inside a wrapped line the caret is measured from that line's start");
  assert.deepEqual(caretSpot(typed, typed.length, text), { x: 77, y: 50, height: 25 }, "at the end the caret follows the last line");
}
{
  const typed = "abcdefghij";
  const text = label(typed, 33);
  assert.deepEqual(caretSpot(typed, 3, text), { x: 0, y: 25, height: 25 }, "where a long word was cut the caret starts the next line");
  assert.deepEqual(caretSpot(typed, 5, text), { x: 22, y: 25, height: 25 }, "further into a cut word the caret is on the piece it is in");
}
{
  const typed = "one\n\ntwo";
  const text = label(typed, 1000);
  assert.deepEqual(caretSpot(typed, 4, text), { x: 0, y: 25, height: 25 }, "on an empty typed line the caret is at its start");
  assert.deepEqual(caretSpot(typed, 6, text), { x: 11, y: 50, height: 25 }, "after typed new lines the caret counts each one");
}
{
  const typed = "a free text that is long";
  const text = { text: "a free text\nthat is long", containerId: null, fontSize: 20 };
  assert.deepEqual(caretSpot(typed, typed.length, text), { x: 264, y: 0, height: 25 }, "a free text's textarea does not wrap, so its caret stays on the typed line");
}
{
  const text = { text: "", containerId: "box", fontSize: 40, lineHeight: 1.5 };
  assert.deepEqual(caretSpot("", 0, text), { x: 0, y: 0, height: 60 }, "an empty label's caret is as tall as its font's line");
}
{
  const typed = "incentive = some sort of reward schema, it does not unique to an user\ngrant = unique to 1 user, 1 incentive can have multiple grants, a grant is a commit from us to \"willing to give\" this reward\n        to the user. However it's up to them if they want to claim it or not\nbundle = combination of grant so that if they win big they can claim multiple grants as a bundle instead of each individual one\nbudget = total amount of grant with limitation";
  const text = { text: wrapText(typed, 20, 1034.56), originalText: typed, containerId: null, autoResize: false, fontSize: 20, lineHeight: 1.25, textAlign: "left", width: 1034.56 };
  assert.equal(text.text.split("\n")[2], "\"willing to give\" this reward", "the fixed width wraps line 2 after 'commit from us to'");
  const end = typed.indexOf("\n        to the user");
  assert.equal(caretSpot(typed, end + 1, text).y, 3 * 25, "after the wrap a fixed-width free text's caret is on the wrapped line, not the typed one");
  assert.equal(caretSpot(typed, typed.length, text).y, 6 * 25, "at the end the caret counts every wrapped line");
}
console.log("caret_test ok");
{
  const typed = "ab\nabcd";
  const base = { text: typed, containerId: "box", fontSize: 20, lineHeight: 1.25, width: 44 };
  const spot = (textAlign, offset) => caretSpot(typed, offset, { ...base, textAlign });
  assert.deepEqual(spot("left", 1), { x: 11, y: 0, height: 25 }, "a left line starts at the text's left edge");
  assert.deepEqual(spot("center", 1), { x: 11 + 11, y: 0, height: 25 }, "a centred line starts half its spare width in");
  assert.deepEqual(spot("right", 1), { x: 11 + 22, y: 0, height: 25 }, "a right line starts all its spare width in");
  assert.deepEqual(spot("center", 5), { x: 22, y: 25, height: 25 }, "on a centred line the caret is at its offset plus the width before it");
  assert.deepEqual(spot("center", 7), { x: 44, y: 25, height: 25 }, "a line as wide as the text is not shifted");
  assert.deepEqual(lineOffset({ ...base, textAlign: "center" }, "ab"), 11, "a short centred line is moved by half the spare width");
}
