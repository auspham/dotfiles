import assert from "node:assert/strict";
import { moveLayers, layerChanges } from "../order.js";
import { mergeElements } from "../write.js";
import { applyChanges } from "../scene.js";

// A made-up stack, bottom to top: box "a" with its label written at the end of the file (as the pane writes labels), a deleted element, "b", "c".
const box = (id) => ({ id, type: "rectangle", x: 0, y: 0, width: 10, height: 10, version: 1, versionNonce: 5, index: `a${id}` });
function stack() {
  return [box("a"), { ...box("gone"), isDeleted: true }, box("b"), box("c"), { id: "a-label", type: "text", x: 0, y: 0, text: "A", containerId: "a", version: 1, versionNonce: 5 }];
}
const ids = (elements) => elements.map((e) => e.id);

assert.deepEqual(ids(moveLayers(stack(), ["a"], "front")), ["gone", "b", "c", "a", "a-label"], "bring to front puts the box and its label on top");
assert.deepEqual(ids(moveLayers(stack(), ["c"], "back")), ["c", "a", "gone", "b", "a-label"], "send to back puts the element at the bottom");
assert.deepEqual(ids(moveLayers(stack(), ["a"], "forward")), ["gone", "b", "a", "a-label", "c"], "bring forward steps over the deleted element to pass the next live one");
assert.deepEqual(ids(moveLayers(stack(), ["c"], "backward")), ["a", "gone", "c", "b", "a-label"], "send backward passes the one live element below");
assert.deepEqual(ids(moveLayers(stack(), ["a-label"], "front")), ["a", "gone", "b", "c", "a-label"], "a label moves by itself only when it is what is moved");
{
  const labelled = [box("x"), box("a"), { id: "a-label", type: "text", containerId: "a" }, box("y")];
  assert.deepEqual(ids(moveLayers(labelled, ["y"], "backward")), ["x", "y", "a", "a-label"], "send backward passes a box and its label as one");
  assert.deepEqual(ids(moveLayers(labelled, ["x"], "forward")), ["a", "a-label", "x", "y"], "bring forward passes a box and its label as one");
}
{
  const farLabel = (box) => ({ id: `${box}-label`, type: "text", containerId: box });
  assert.deepEqual(ids(moveLayers([box("x"), box("a"), box("b"), box("c"), farLabel("a")], ["x"], "forward")), ["a", "x", "b", "c", "a-label"], "bring forward passes one box even when its label sits at the end of the file");
  assert.deepEqual(ids(moveLayers([box("a"), box("b"), box("c"), farLabel("a"), box("d")], ["d"], "backward")), ["a", "b", "d", "c", "a-label"], "send backward steps over a label away from its box");
  assert.deepEqual(moveLayers([null, box("a"), box("b")], ["b"], "backward").map((e) => e?.id ?? null), [null, "b", "a"], "an entry that is not an element is stepped over");
}
{
  const top = [box("a"), box("b")];
  assert.equal(moveLayers(top, ["b"], "front"), top, "a move that changes nothing gives back the same array");
  assert.deepEqual(layerChanges(top, ["b"], "forward"), [], "and makes no changes");
  assert.deepEqual(layerChanges(stack(), ["a"], "front").map((e) => [e.id, e.index]), [["a", null], ["a-label", null]], "the moved box and label have their index cleared for Excalidraw to refill");
}
{
  const changes = layerChanges(stack(), ["c"], "back");
  const { elements, applied } = mergeElements(stack(), changes, 1, { ids: ["c"], move: "back" });
  assert.deepEqual([ids(elements), applied, elements[0].version], [["c", "a", "gone", "b", "a-label"], ["c"], 2], "the write reorders the file's own array and bumps the moved element");
  const newer = stack().map((e) => (e.id === "c" ? { ...e, version: 9 } : e));
  assert.deepEqual(ids(mergeElements(newer, changes, 1, { ids: ["c"], move: "back" }).elements), ids(newer), "a move whose element lost the merge does not reorder");
}
{
  const scene = applyChanges({ raw: [], elements: [], background: "#ffffff" }, stack());
  const moved = applyChanges(scene, layerChanges(scene.raw, ["a"], "front"), { ids: ["a"], move: "front" });
  assert.deepEqual(ids(moved.elements), ["b", "c", "a", "a-label"], "the pane draws the moved order at once");
}
{
  // Several selected: x and y apart, then a and its label next to b.
  const row = () => [box("x"), box("p"), box("y"), box("q"), box("a"), { id: "a-label", type: "text", containerId: "a" }, box("b")];
  assert.deepEqual(ids(moveLayers(row(), ["y", "x"], "front")), ["p", "q", "a", "a-label", "b", "x", "y"], "bring to front puts them all on top in the order they had");
  assert.deepEqual(ids(moveLayers(row(), ["b", "y"], "back")), ["y", "b", "x", "p", "q", "a", "a-label"], "send to back puts them all at the bottom in the order they had");
  assert.deepEqual(ids(moveLayers(row(), ["x", "y"], "forward")), ["p", "x", "q", "y", "a", "a-label", "b"], "bring forward steps each one past the next element");
  assert.deepEqual(ids(moveLayers(row(), ["a", "b"], "forward")), ids(row()), "selected elements already on top stay, never stepping past each other");
  assert.deepEqual(ids(moveLayers(row(), ["q", "a"], "forward")), ["x", "p", "y", "b", "q", "a", "a-label"], "a run of selected elements steps past the next one as one");
  assert.deepEqual(ids(moveLayers(row(), ["x", "p"], "backward")), ids(row()), "selected elements already at the bottom stay");
  assert.deepEqual(ids(moveLayers(row(), ["a", "b"], "backward")), ["x", "p", "y", "a", "a-label", "b", "q"], "send backward steps a run past the one below");
  const changes = layerChanges(row(), ["x", "a"], "front");
  assert.deepEqual(changes.map((e) => [e.id, e.index ?? null]), [["x", null], ["a", null], ["a-label", null]], "the changes are every moved element and label with its index cleared");
  const { elements } = mergeElements(row(), changes, 1, { ids: ["x", "a"], move: "front" });
  assert.deepEqual(ids(elements), ["p", "y", "q", "b", "x", "a", "a-label"], "and the write moves them all on the file's array");
}
console.log("order ok");
