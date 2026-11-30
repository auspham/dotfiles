import assert from "node:assert/strict";
import { resizeOne, nextSize, placeBox } from "../resize.js";

// A made-up drag of a handle of the element `id` to `at`, pressed right on the handle's point.
const drag = (id, handle, at, keys = {}) => ({ kind: "resize", ids: [id], handle, start: at, at, points: [at], offset: { x: 0, y: 0 }, shift: false, alt: false, ...keys });
const byId = (changes) => Object.fromEntries(changes.map((el) => [el.id, el]));
const boxOf = (el) => [el.x, el.y, el.width, el.height];

const box = { id: "box", type: "rectangle", x: 100, y: 100, width: 200, height: 100, custom: "kept" };
const one = (handle, at, keys) => byId(resizeOne([box], drag("box", handle, at, keys))).box;

{
  assert.deepEqual(boxOf(one("se", { x: 350, y: 250 })), [100, 100, 250, 150], "a corner resizes from the opposite corner");
  assert.deepEqual(boxOf(one("nw", { x: 150, y: 120 })), [150, 120, 150, 80], "the top-left corner keeps the bottom right where it was");
  assert.deepEqual(boxOf(one("e", { x: 400, y: 0 })), [100, 100, 300, 100], "a side changes only its own width, whatever the pointer's height");
  assert.equal(one("se", { x: 350, y: 250 }).custom, "kept", "fields the resize does not touch are kept");
}
{
  assert.deepEqual(boxOf(one("se", { x: 500, y: 150 }, { shift: true })), [100, 100, 400, 200], "Shift on a corner keeps the aspect ratio by the larger change");
  assert.deepEqual(boxOf(one("e", { x: 400, y: 0 }, { shift: true })), [100, 75, 300, 150], "Shift on a side grows the other side to match, about its middle");
  assert.deepEqual(boxOf(one("se", { x: 350, y: 250 }, { alt: true })), [50, 50, 300, 200], "Alt resizes about the centre");
  assert.deepEqual(boxOf(one("se", { x: 50, y: 250 })), [50, 100, 50, 150], "dragged past the opposite side it flips over");
  assert.deepEqual(boxOf(one("nw", { x: 350, y: 100 })), [300, 100, 50, 100], "and the same from the other corner");
  assert.deepEqual(resizeOne([box], drag("box", "e", { x: 100, y: 0 })), [], "a box squashed flat is left as it was");
}
{
  const pressed = { ...drag("box", "se", { x: 355, y: 254 }), offset: { x: 5, y: 4 } };
  assert.deepEqual(boxOf(byId(resizeOne([box], pressed)).box), [100, 100, 250, 150], "a press beside the handle drags its corner by the same offset, so it does not jump");
  assert.deepEqual(nextSize(box, "s", { x: 0, y: 150 }, { shift: false, alt: false }), { width: 200, height: 50 }, "the bottom handle sets only the height");
  assert.deepEqual(placeBox(box, "n", { width: 200, height: -20 }, false), { x: 100, y: 200, width: 200, height: 20 }, "a negative height flips below the bottom it was kept against");
}
{
  const pen = { id: "pen", type: "freedraw", x: 0, y: 0, width: 10, height: 20, points: [[0, 0], [10, 0], [10, 20]] };
  const grown = byId(resizeOne([pen], drag("pen", "se", { x: 20, y: 40 }))).pen;
  assert.deepEqual([grown.width, grown.height, grown.points], [20, 40, [[0, 0], [20, 0], [20, 40]]], "a pen stroke's points scale with its box");
  const flipped = byId(resizeOne([pen], drag("pen", "se", { x: -10, y: 20 }))).pen;
  assert.deepEqual([flipped.x, flipped.points], [0, [[0, 0], [-10, 0], [-10, 20]]], "and mirror when it flips");
}
{
  const note = { id: "note", type: "text", x: 0, y: 0, width: 55, height: 25, text: "hello", originalText: "hello", fontSize: 20, lineHeight: 1.25 };
  const text = (handle, at, keys) => byId(resizeOne([note], drag("note", handle, at, keys))).note;
  const big = text("se", { x: 110, y: 25 });
  assert.deepEqual([...boxOf(big), big.fontSize], [0, 0, 110, 50, 40], "a text dragged by a corner scales its font by the larger change");
  assert.deepEqual(boxOf(text("nw", { x: -55, y: -25 })), [-55, -25, 110, 50], "from the top-left it keeps its bottom right");
  assert.equal(text("se", { x: -100, y: -100 }).fontSize, 1, "past its other corner it stops at font size 1 rather than flipping");
  assert.deepEqual([...boxOf(text("s", { x: 0, y: 50 })), text("s", { x: 0, y: 50 }).fontSize], [-27.5, 0, 110, 50, 40], "the bottom side scales it too, about its middle");
}
{
  const note = { id: "note", type: "text", x: 0, y: 0, width: 121, height: 25, text: "hello world", originalText: "hello world", fontSize: 20, lineHeight: 1.25, autoResize: true };
  const narrow = byId(resizeOne([note], drag("note", "e", { x: 70, y: 0 }))).note;
  assert.deepEqual([narrow.text, narrow.width, narrow.height, narrow.fontSize, narrow.autoResize], ["hello\nworld", 70, 50, 20, false], "a side wraps a text to the new width and keeps that width");
  assert.deepEqual(boxOf(byId(resizeOne([note], drag("note", "w", { x: 51, y: 0 }))).note), [51, 0, 70, 50], "the left side keeps its right edge");
  assert.equal(byId(resizeOne([note], drag("note", "e", { x: -50, y: 0 }))).note.width, 21, "it is never narrower than a space and its padding");
}

// A made-up labelled box with an arrow ending on its left side.
const card = { id: "card", type: "rectangle", x: 0, y: 0, width: 60, height: 100, boundElements: [{ type: "text", id: "card-label" }, { type: "arrow", id: "in" }] };
const cardLabel = { id: "card-label", type: "text", x: 8, y: 12.5, width: 44, height: 75, text: "Ask\nthe\nteam", originalText: "Ask the team", fontSize: 20, lineHeight: 1.25, textAlign: "center", verticalAlign: "middle", containerId: "card" };
const inArrow = { id: "in", type: "arrow", x: -100, y: 50, width: 96, height: 0, points: [[0, 0], [96, 0]], endBinding: { elementId: "card", mode: "orbit", fixedPoint: [-4 / 60, 0.5] } };
const diagram = [card, cardLabel, inArrow];
{
  const c = byId(resizeOne(diagram, drag("card", "e", { x: 200, y: 0 })));
  assert.deepEqual([c["card-label"].text, c["card-label"].x, c["card-label"].y], ["Ask the team", 34, 37.5], "a wider box unwraps its label and centres it again");
  const n = byId(resizeOne(diagram, drag("card", "n", { x: 0, y: 60 })));
  assert.deepEqual(boxOf(n.card), [0, 15, 60, 85], "a box too short for its label grows back upward while dragged by its top, keeping its bottom");
  assert.equal(n["card-label"].y, 20, "and its label is placed in the grown box");
  const thin = byId(resizeOne(diagram, drag("card", "e", { x: -100, y: 0 }))).card;
  assert.deepEqual([thin.x, thin.width], [0, 21], "a labelled box stops at one character wide and does not flip");
  const scaled = byId(resizeOne(diagram, drag("card", "se", { x: 120, y: 200 }, { shift: true })));
  assert.equal(scaled["card-label"].fontSize, 20 * (110 / 50), "Shift scales the label's font with the room it gets");
}
{
  const c = byId(resizeOne(diagram, drag("card", "w", { x: -50, y: 0 })));
  assert.deepEqual([c.card.x, c.card.width], [-50, 110], "the left side moves the box's left edge");
  assert.ok(Math.abs(c.in.x + c.in.points[1][0] - (-50 - (4 / 60) * 110)) < 1e-9, "a bound arrow's end stays at its fixedPoint on the resized box");
  const loose = [card, cardLabel, { ...inArrow, endBinding: { elementId: "card", focus: 0, gap: 4 } }];
  const d = byId(resizeOne(loose, drag("card", "w", { x: -50, y: 0 })));
  assert.ok(Math.abs(d.in.x + d.in.points[1][0] - (-50 - (4 / 60) * 110)) < 1e-9, "a binding with no fixedPoint keeps the end's place in the old box");
}
console.log("resize ok");
