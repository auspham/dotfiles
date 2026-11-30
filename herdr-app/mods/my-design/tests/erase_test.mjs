import assert from "node:assert/strict";
import { erasedAlong, newErase, eraseTo, fadedElements, previewChanges, releaseChanges } from "../erase.js";
import { deleteElements } from "../edit.js";
import { hitAll } from "../hit.js";
import { applyChanges } from "../scene.js";
import { DEFAULT_STYLE } from "../build.js";

// The house style in one stroke colour.
const ink = (strokeColor) => ({ ...DEFAULT_STYLE, strokeColor });

// A made-up diagram: unfilled box "a" (labelled) -> unfilled box "b" by arrow "ab", a filled box "c" with box "d" on top of it, and a free note far away.
function diagram() {
  const style = { strokeWidth: 2, strokeColor: "#1e1e1e", backgroundColor: "transparent", opacity: 100 };
  const a = { ...style, id: "a", type: "rectangle", x: 0, y: 0, width: 100, height: 60, boundElements: [{ type: "text", id: "a-label" }, { id: "ab", type: "arrow" }] };
  const aLabel = { ...style, id: "a-label", type: "text", x: 28, y: 17.5, width: 44, height: 25, text: "Ask", fontSize: 20, lineHeight: 1.25, containerId: "a" };
  const b = { ...style, id: "b", type: "rectangle", x: 300, y: 0, width: 100, height: 60, boundElements: [{ id: "ab", type: "arrow" }] };
  const ab = {
    ...style, id: "ab", type: "arrow", x: 106, y: 30, width: 188, height: 0, points: [[0, 0], [188, 0]],
    startBinding: { elementId: "a", mode: "orbit", fixedPoint: [1.06, 0.5] }, endBinding: { elementId: "b", mode: "orbit", fixedPoint: [-0.06, 0.5] },
  };
  const c = { ...style, id: "c", type: "rectangle", x: 0, y: 200, width: 100, height: 100, backgroundColor: "#ffc9c9" };
  const d = { ...style, id: "d", type: "rectangle", x: 20, y: 220, width: 60, height: 60, backgroundColor: "#a5d8ff" };
  const note = { ...style, id: "note", type: "text", x: 600, y: 600, width: 55, height: 25, text: "hello", fontSize: 20, lineHeight: 1.25, containerId: null };
  return [a, aLabel, b, ab, c, d, note];
}
const raw = diagram();
const scene = applyChanges({ raw: [], elements: [], background: "#ffffff" }, raw);
const byId = (changes) => Object.fromEntries(changes.map((el) => [el.id, el]));

assert.deepEqual(hitAll(scene.elements, { x: 50, y: 250 }, 1), ["d", "c"], "every element under a point is hit, topmost first, not just the top one");
assert.deepEqual(hitAll(scene.elements, { x: 50, y: 30 }, 1), ["a"], "a label answers its container, and an unfilled box is not hit in its empty middle");
{
  assert.deepEqual(erasedAlong(scene.elements, { x: 200, y: -100 }, { x: 200, y: 100 }, 1), ["ab"], "a stroke across an arrow erases it");
  const fast = erasedAlong(scene.elements, { x: -50, y: 30 }, { x: 450, y: 30 }, 1);
  assert.deepEqual(fast.sort(), ["a", "ab", "b"], "one fast move straight across erases everything between its ends, not only where the pointer landed");
  assert.deepEqual(erasedAlong(scene.elements, { x: 500, y: 500 }, { x: 550, y: 550 }, 1), [], "a stroke over empty canvas erases nothing");
}
{
  const click = newErase(scene.elements, { x: 650, y: 610 }, 1);
  assert.deepEqual(click.erased, ["note"], "a click with the eraser erases what is under it");
  const drag = eraseTo(scene.elements, eraseTo(scene.elements, newErase(scene.elements, { x: 200, y: -10 }, 1), { x: 200, y: 50 }, 1), { x: 50, y: 250 }, 1);
  assert.deepEqual([...drag.erased].sort(), ["ab", "c", "d"], "a drag keeps everything it has passed, each once");
  assert.deepEqual(drag.at, { x: 50, y: 250 }, "the drag follows the pointer");
}
for (const order of [["a", "ab"], ["ab", "a"]]) {
  const c = byId(deleteElements(raw, order));
  const said = `erasing a box and its bound arrow (${order.join(" then ")})`;
  assert.deepEqual([c.a.isDeleted, c.ab.isDeleted, c["a-label"].isDeleted], [true, true, true], `${said} deletes both and the box's label`);
  assert.deepEqual(c.b.boundElements, [], `${said} takes the arrow off the other box`);
  assert.equal(c.b.isDeleted, undefined, `${said} leaves the other box`);
  assert.equal(c.note, undefined, `${said} leaves what was not erased untouched`);
}
{
  const c = byId(deleteElements(raw, ["b"]));
  assert.deepEqual([c.b.isDeleted, c.ab.isDeleted, c.ab.endBinding, c.ab.startBinding.elementId], [true, undefined, null, "a"], "erasing a box alone unbinds the arrow's end there and keeps the arrow");
  const after = applyChanges(scene, deleteElements(raw, ["a", "c"]));
  assert.deepEqual(after.raw.map((el) => el.id), ["b", "ab", "d", "note"], "the erased elements and their labels are gone from the drawing");
}
{
  const faded = byId(fadedElements(raw, ["a", "note"]));
  assert.deepEqual([faded.a.opacity, faded["a-label"].opacity, faded.note.opacity, faded.b], [20, 20, 20, undefined], "until release, erased elements and their labels show at a fifth of their opacity");
  const drag = { ...newErase(scene.elements, { x: 650, y: 610 }, 1) };
  assert.equal(previewChanges(raw, drag, ink("#1e1e1e"), 1)[0].isDeleted, undefined, "the preview fades, it does not delete");
  assert.equal(releaseChanges(raw, drag, ink("#1e1e1e"), 1)[0].isDeleted, true, "release deletes in one set of changes");
  assert.deepEqual(releaseChanges(raw, { kind: "move", id: "b", start: { x: 0, y: 0 }, at: { x: 1, y: 1 }, points: [] }, ink("#1e1e1e"), 1), [], "a click-sized move makes no changes on release");
}
console.log("erase ok");
