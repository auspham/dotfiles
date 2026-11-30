import assert from "node:assert/strict";
import { caretSpot } from "../caret.js";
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
console.log("caret_test ok");
