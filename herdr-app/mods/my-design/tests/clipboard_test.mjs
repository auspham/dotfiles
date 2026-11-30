import assert from "node:assert/strict";
import { clipboardText, clipboardElements, pasteChanges } from "../clipboard.js";
import { duplicateChanges } from "../duplicate.js";
import { applyChanges, parseScene } from "../scene.js";
import { mergeElements } from "../write.js";

// A made-up flow: box "a" labelled "Ask", an arrow "ab" bound from it to box "b", a box "c" far away grouped with "a", and a text "n" with a comment thread and other customData.
function flow() {
  const a = { id: "a", type: "rectangle", x: 0, y: 0, width: 100, height: 60, groupIds: ["g"], boundElements: [{ type: "text", id: "a-label" }, { type: "arrow", id: "ab" }], index: "a0", version: 3, versionNonce: 7 };
  const label = { id: "a-label", type: "text", x: 35, y: 17, width: 30, height: 25, text: "Ask", containerId: "a", groupIds: ["g"], boundElements: null, index: "a1" };
  const ab = { id: "ab", type: "arrow", x: 100, y: 30, width: 100, height: 0, points: [[0, 0], [100, 0]], groupIds: [], startBinding: { elementId: "a", fixedPoint: [1, 0.5] }, endBinding: { elementId: "b", fixedPoint: [0, 0.5] }, boundElements: null };
  const b = { id: "b", type: "rectangle", x: 200, y: 0, width: 100, height: 60, groupIds: [], boundElements: [{ type: "arrow", id: "ab" }] };
  const c = { id: "c", type: "rectangle", x: 500, y: 500, width: 10, height: 10, groupIds: ["g"], boundElements: null };
  const note = { id: "n", type: "text", x: 140, y: -60, width: 40, height: 25, text: "why?", customData: { tag: "x", thread: { id: "th", resolved: false, posts: [{ by: "user", text: "why?", at: 1 }] } }, groupIds: [], boundElements: null };
  return [a, label, ab, b, c, note];
}
const els = flow();
const find = (list, pred) => list.find(pred);

{
  const text = clipboardText(els, ["a", "ab"]);
  const data = JSON.parse(text);
  assert.equal(data.type, "excalidraw/clipboard", "a copy is Excalidraw's clipboard JSON, which excalidraw.com pastes");
  assert.deepEqual(data.elements.map((el) => el.id), ["a", "a-label", "ab"], "it holds the selected elements and their labels, in file order");
  assert.deepEqual(data.files, {}, "and no files");
  assert.deepEqual(clipboardElements(text).map((el) => el.id), ["a", "a-label", "ab"], "and reads back as elements");
}
{
  const pasted = pasteChanges(clipboardText(els, ["a", "ab", "b"]), { x: 1000, y: 1000 });
  const [a, label, ab, b] = pasted.changes;
  assert.ok(pasted.changes.every((el) => !els.some((o) => o.id === el.id)), "pasted elements get new ids");
  assert.deepEqual([a.x, a.y, b.x + b.width, b.y + b.height], [850, 970, 1150, 1030], "the copy is centred on the point, as Excalidraw pastes at the pointer");
  assert.equal(label.containerId, a.id, "a pasted label is in the pasted box");
  assert.deepEqual(a.boundElements.map((e) => e.id), [label.id, ab.id], "the pasted box lists its pasted label and arrow");
  assert.deepEqual([ab.startBinding.elementId, ab.endBinding.elementId, ab.startBinding.fixedPoint], [a.id, b.id, [1, 0.5]], "the pasted arrow is bound to the pasted boxes where it was");
  assert.notEqual(a.groupIds[0], "g", "groups get new ids");
  assert.equal(a.groupIds[0], label.groupIds[0], "the same new id for each element of a group");
  assert.deepEqual([a.index, a.version], [null, 1], "with no index, for Excalidraw to fill in, and a first version");
  assert.deepEqual(pasted.selected, [a.id, ab.id, b.id], "what was pasted is selected, but labels");
}
{
  const [ab] = pasteChanges(clipboardText(els, ["ab"]), { x: 0, y: 0 }).changes;
  assert.deepEqual([ab.startBinding, ab.endBinding], [null, null], "an arrow pasted without its boxes is bound to nothing");
  const [box] = pasteChanges(clipboardText(els, ["b"]), { x: 0, y: 0 }).changes;
  assert.deepEqual(box.boundElements, [], "a box pasted without its arrow lists none");
  assert.equal(JSON.parse(clipboardText(els, ["n"])).elements[0].customData.thread, undefined, "a copy on the clipboard carries no comment thread");
  const [pasted] = pasteChanges(JSON.stringify({ type: "excalidraw/clipboard", elements: [els[5]] }), { x: 0, y: 0 }).changes;
  assert.deepEqual(pasted.customData, { tag: "x" }, "a pasted element has no comment thread, whatever the clipboard held, and keeps its other customData");
  assert.equal(duplicateChanges(els, ["n"]).changes[0].customData.thread, undefined, "nor has a duplicate");
}
{
  assert.equal(pasteChanges("just some words", { x: 0, y: 0 }), null, "plain text pastes no elements");
  assert.equal(pasteChanges(undefined, { x: 0, y: 0 }), null, "nor does an empty clipboard");
  const fromWeb = JSON.stringify({ type: "excalidraw/clipboard", elements: [{ id: "w", type: "ellipse", x: 5, y: 5, width: 10, height: 10 }, { id: "gone", type: "ellipse", x: 0, y: 0, isDeleted: true }] });
  assert.equal(pasteChanges(fromWeb, { x: 0, y: 0 }).changes.length, 1, "a copy from excalidraw.com pastes its live elements");
}
{
  const copy = duplicateChanges(els, ["a"]);
  const [a, label] = copy.changes;
  assert.deepEqual([a.x, a.y, label.x], [10, 10, 45], "Duplicate copies the box and its label 10 right and down");
  assert.deepEqual(copy.selected, [a.id], "and selects the copy, not its label");
  assert.equal(a.boundElements.length, 1, "the copy lists its own label, not the arrow left behind");
  const merged = mergeElements(els, copy.changes, 1, copy.layer).elements.map((el) => el.id);
  assert.deepEqual(merged.slice(0, 4), ["a", "a-label", a.id, label.id], "the copy goes right after the original and its label in the file");
  const shown = applyChanges(parseScene(JSON.stringify({ elements: els })).scene, copy.changes, copy.layer).raw.map((el) => el.id);
  assert.deepEqual(shown.slice(0, 4), merged.slice(0, 4), "and shows there before it is written");
}
console.log("clipboard ok");
