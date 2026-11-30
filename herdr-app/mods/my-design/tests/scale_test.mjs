import assert from "node:assert/strict";
import { scaleMany } from "../scale.js";

// A made-up drag of a handle of the box around `ids` to `at`, pressed right on the handle's point.
const drag = (ids, handle, at, keys = {}) => ({ kind: "resize", ids, handle, start: at, at, points: [at], offset: { x: 0, y: 0 }, shift: false, alt: false, ...keys });
const byId = (changes) => Object.fromEntries(changes.map((el) => [el.id, el]));
const boxOf = (el) => [el.x, el.y, el.width, el.height];

// Box "a" (labelled) -> box "b" by an arrow, and a free note under "a".
const a = { id: "a", type: "rectangle", x: 0, y: 0, width: 100, height: 100, boundElements: [{ type: "text", id: "a-label" }, { type: "arrow", id: "ab" }] };
const aLabel = { id: "a-label", type: "text", x: 33, y: 37.5, width: 33, height: 25, text: "Ask", originalText: "Ask", fontSize: 20, lineHeight: 1.25, textAlign: "center", verticalAlign: "middle", containerId: "a" };
const b = { id: "b", type: "rectangle", x: 200, y: 0, width: 100, height: 50, boundElements: [{ type: "arrow", id: "ab" }] };
const ab = {
  id: "ab", type: "arrow", x: 106, y: 30, width: 88, height: 0, points: [[0, 0], [88, 0]],
  startBinding: { elementId: "a", mode: "orbit", fixedPoint: [1.06, 0.3] }, endBinding: { elementId: "b", mode: "orbit", fixedPoint: [-0.06, 0.6] },
};
const note = { id: "note", type: "text", x: 0, y: 150, width: 55, height: 25, text: "hello", originalText: "hello", fontSize: 20, lineHeight: 1.25 };
const diagram = [a, aLabel, b, ab, note];
const scale = (ids, handle, at, keys) => byId(scaleMany(diagram, drag(ids, handle, at, keys)));

{
  const c = scale(["a", "b"], "se", { x: 600, y: 200 });
  assert.deepEqual([boxOf(c.a), boxOf(c.b)], [[0, 0, 200, 200], [400, 0, 200, 100]], "a corner scales everything about the opposite corner");
  assert.equal(c["a-label"].fontSize, 20, "without Shift a label keeps its font size");
  assert.deepEqual([c["a-label"].x + c["a-label"].width / 2, c["a-label"].y + c["a-label"].height / 2], [100, 100], "and is centred in its scaled box");
  const end = [c.ab.x + c.ab.points[1][0], c.ab.y + c.ab.points[1][1]];
  assert.deepEqual([c.ab.x, c.ab.y, ...end], [212, 60, 388, 60], "an arrow left out of the selection keeps both ends at their fixedPoints on the scaled boxes");
}
{
  const c = scale(["a", "b"], "e", { x: 450, y: 0 });
  assert.deepEqual([boxOf(c.a), boxOf(c.b)], [[0, 0, 150, 100], [300, 0, 150, 50]], "a side scales only across");
  const s = scale(["a", "b"], "se", { x: 600, y: 100 }, { shift: true });
  assert.deepEqual(boxOf(s.b), [400, 0, 200, 100], "Shift keeps the aspect ratio by the larger change");
  assert.equal(s["a-label"].fontSize, 40, "and scales the labels' font with it");
  assert.deepEqual(boxOf(scale(["a", "b"], "se", { x: 450, y: 150 }, { alt: true }).a), [-150, -50, 200, 200], "Alt scales about the centre");
  assert.deepEqual(boxOf(scale(["a", "b"], "se", { x: -300, y: 100 }).b), [-300, 0, 100, 50], "dragged past the opposite side everything flips over");
}
{
  const c = scale(["a", "note"], "e", { x: 200, y: 0 });
  assert.deepEqual([boxOf(c.a), c.note.fontSize, boxOf(c.note)], [[0, -87.5, 200, 200], 40, [0, 212.5, 110, 50]], "with a free text in the selection it always scales evenly about the side's middle, the text's font too");
}
{
  const c = scale(["a", "b", "ab"], "se", { x: 600, y: 200 });
  assert.deepEqual([c.ab.x, c.ab.y, c.ab.points[1]], [212, 60, [176, 0]], "a selected arrow is scaled with the rest");
  assert.deepEqual([c.ab.startBinding, c.ab.endBinding], [ab.startBinding, ab.endBinding], "and keeps its bindings");
  assert.deepEqual(scaleMany(diagram, drag(["a", "b"], "s", { x: 0, y: 0 })), [], "a selection squashed flat is left as it was");
}
console.log("scale ok");
