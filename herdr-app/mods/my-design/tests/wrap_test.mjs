import assert from "node:assert/strict";
import { wrapText, breakTokens } from "../wrap.js";
import { labelMaxWidth, labelMaxHeight, sizeForLabel, fitLabel } from "../label.js";

// Every ASCII character of Comic Shanns at size 20 is 11 wide, so a width of 33 holds three.
{
  assert.equal(wrapText("Handle the request", 20, 1000), "Handle the request", "a line that fits is kept as typed");
  assert.equal(wrapText("Handle the request", 20, 90), "Handle\nthe\nrequest", "a line too wide breaks between words, dropping the space at the break");
  assert.equal(wrapText("abcdefghij", 20, 33), "abc\ndef\nghi\nj", "a word wider than the room is cut by character");
  assert.equal(wrapText("well-known", 20, 66), "well-\nknown", "a hyphen is a place to break, kept on the first line");
  assert.equal(wrapText("f(a)[b]", 20, 50), "f(a)\n[b]", "a closing bracket followed by an opening one is a place to break");
  assert.equal(wrapText("one two\nthree", 20, 80), "one two\nthree", "typed new lines are kept and each line wraps on its own");
  assert.equal(wrapText("ab   ", 20, 33), "ab ", "trailing spaces on the last line are kept only as far as they fit");
  assert.equal(wrapText("ab cd", 20, Infinity), "ab cd", "no room limit leaves the text alone");
  assert.deepEqual(breakTokens("go  on-line"), ["go", " ", " ", "on-", "line"], "every space is its own token, and a hyphen ends one");
}
{
  const box = (type, width, height) => ({ id: type, type, x: 0, y: 0, width, height });
  assert.deepEqual([labelMaxWidth(box("rectangle", 100, 60)), labelMaxHeight(box("rectangle", 100, 60))], [90, 50], "a rectangle's label has its box less 5 of padding each side");
  assert.deepEqual([labelMaxWidth(box("ellipse", 100, 60)), labelMaxHeight(box("ellipse", 100, 60))], [61, 32], "an ellipse's label has the square inside it less the padding");
  assert.deepEqual([labelMaxWidth(box("diamond", 100, 60)), labelMaxHeight(box("diamond", 100, 60))], [40, 20], "a diamond's label has half its box less the padding");
  assert.equal(labelMaxWidth({ type: "arrow", width: 188 }, 20), 220, "an arrow's label has at least 11 times its font size");
  assert.equal(labelMaxWidth({ type: "arrow", width: 400 }, 20), 280, "a long arrow's label has 70% of its width");
  assert.deepEqual([sizeForLabel(75, "rectangle"), sizeForLabel(75, "ellipse"), sizeForLabel(75, "diamond")], [85, 120, 170], "each shape grows to hold the label plus its padding");
}
{
  const shape = { id: "s", type: "rectangle", x: 0, y: 0, width: 100, height: 60 };
  const label = { id: "l", type: "text", text: "", originalText: "Handle the request", fontSize: 20, lineHeight: 1.25, textAlign: "center", verticalAlign: "middle", containerId: "s" };
  const { label: fitted, container } = fitLabel(label, shape);
  assert.deepEqual([fitted.text, fitted.originalText, fitted.width, fitted.height], ["Handle\nthe\nrequest", "Handle the request", 77, 75], "the label stores its text wrapped and keeps what was typed");
  assert.equal(container.height, 85, "the rectangle grows taller to hold three lines");
  assert.deepEqual([fitted.x, fitted.y], [11.5, 5], "the label is centred in the grown rectangle's room");
  const short = fitLabel({ ...label, originalText: "Go" }, shape);
  assert.equal(short.container, shape, "a label that fits leaves its container as it is");
  assert.deepEqual([short.label.x, short.label.y], [39, 17.5], "and sits in its middle");
  const top = fitLabel({ ...label, originalText: "Go", verticalAlign: "top", textAlign: "left" }, shape);
  assert.deepEqual([top.label.x, top.label.y], [5, 5], "a label aligned top left starts at the padding");
  const ellipse = fitLabel({ ...label, originalText: "a\nb\nc" }, { ...shape, type: "ellipse" });
  assert.equal(ellipse.container.height, 120, "an ellipse grows taller as Excalidraw grows it");
}
console.log("wrap ok");
