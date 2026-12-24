import assert from "node:assert/strict";
import { pressSelection, clickSelection, boxSelection, selectAll, stillThere, selectWritten, sharedStyle } from "../select.js";
import { parseScene } from "../scene.js";
import { DEFAULT_STYLE } from "../build.js";

// A made-up drawing: two filled boxes side by side, the first labelled, an arrow under them, and a locked box far right.
const raw = [
  { id: "a", type: "rectangle", x: 0, y: 0, width: 100, height: 60, backgroundColor: "#a5d8ff", strokeColor: "#1e1e1e", strokeWidth: 2, strokeStyle: "solid", opacity: 100, roundness: { type: 3 } },
  { id: "a-label", type: "text", x: 30, y: 20, width: 40, height: 20, text: "A", containerId: "a", strokeColor: "#1e1e1e", strokeWidth: 2, strokeStyle: "solid", opacity: 100, roundness: null },
  { id: "b", type: "rectangle", x: 200, y: 0, width: 100, height: 60, backgroundColor: "#ffc9c9", strokeColor: "#e03131", strokeWidth: 4, strokeStyle: "solid", opacity: 60, roundness: null },
  { id: "c", type: "arrow", x: 0, y: 120, width: 300, height: 0, points: [[0, 0], [300, 0]], strokeColor: "#1e1e1e", strokeWidth: 2, strokeStyle: "dashed", opacity: 100, roundness: { type: 2 } },
  { id: "pinned", type: "rectangle", x: 400, y: 0, width: 50, height: 50, backgroundColor: "#ffec99", locked: true },
];
const { elements } = parseScene(JSON.stringify({ elements: raw })).scene;
const press = (selected, x, y, shift = false) => pressSelection(elements, selected, { point: { x, y }, zoom: 1, shift });
const byIds = (ids) => raw.filter((el) => ids.includes(el.id));

{
  const p = press([], 50, 30);
  assert.deepEqual([p.selected, p.kind, p.added], [["a"], "move", true], "a press on an element selects it alone and drags it");
  assert.deepEqual(press(["b"], 50, 30).selected, ["a"], "a press on another element replaces the selection");
  assert.deepEqual(press(["b"], 50, 30, true).selected, ["b", "a"], "Shift-press adds the element");
  assert.deepEqual(press(["a"], 35, 25).selected, ["a"], "a press on a label is a press on its box");
}
{
  const p = press(["a", "b"], 250, 30);
  assert.deepEqual([p.selected, p.kind, p.added], [["a", "b"], "move", false], "a press on one of several selected keeps them all, to move them together");
  assert.deepEqual(clickSelection(elements, p.selected, p), ["b"], "let go without a drag, a plain click keeps only what it hit");
  const shifted = press(["a", "b"], 250, 30, true);
  assert.deepEqual(clickSelection(elements, shifted.selected, shifted), ["a"], "Shift-click on a selected element takes it off");
  const added = press(["a"], 250, 30, true);
  assert.deepEqual(clickSelection(elements, added.selected, added), ["a", "b"], "Shift-click does not take off what the same press just added");
}
{
  const inside = press(["a", "b"], 150, 30);
  assert.deepEqual([inside.selected, inside.kind], [["a", "b"], "move"], "a press on empty space inside the box around several keeps them, to move them");
  assert.deepEqual(clickSelection(elements, inside.selected, inside), [], "and a click there clears them");
  assert.equal(press(["a"], 150, 30).kind, "box", "one selected element has no such box: empty space starts a selection box");
}
{
  const empty = press(["a"], 150, 300);
  assert.deepEqual([empty.selected, empty.kind], [[], "box"], "a press on empty canvas clears the selection and starts a box");
  assert.deepEqual(clickSelection(elements, empty.selected, empty), [], "a click there leaves nothing selected");
  assert.deepEqual(press(["a"], 150, 300, true).selected, ["a"], "Shift-press on empty canvas keeps the selection");
}
{
  const from = press([], -10, -10);
  assert.deepEqual(boxSelection(elements, from, { x: -10, y: -10 }, { x: 310, y: 70 }), ["a", "b"], "a box selects the elements wholly inside it, never a label by itself");
  assert.deepEqual(boxSelection(elements, from, { x: -10, y: -10 }, { x: 250, y: 70 }), ["a"], "an element only partly inside is left out");
  assert.deepEqual(boxSelection(elements, from, { x: 310, y: 70 }, { x: -10, y: -10 }), ["a", "b"], "a box dragged up and left selects the same");
  assert.deepEqual(boxSelection(elements, from, { x: -10, y: -10 }, { x: 500, y: 200 }), ["a", "b", "c"], "a locked element is never box-selected");
  const shifted = press(["c"], -10, -10, true);
  assert.deepEqual(boxSelection(elements, shifted, { x: -10, y: -10 }, { x: 120, y: 70 }), ["c", "a"], "Shift-drag adds what the box covers to the selection");
}
assert.deepEqual(selectAll(elements), ["a", "b", "c"], "Cmd or Ctrl+A selects every element but labels and locked ones");
assert.deepEqual(stillThere(elements, ["a", "gone"]), ["a"], "a selected element that is no longer in the drawing drops out");
assert.deepEqual(selectWritten(elements, ["b", "c"], ["a"]), ["b", "c"], "undo or redo selects what it wrote back");
assert.deepEqual(selectWritten(elements, ["a-label"], []), ["a"], "a label it wrote back selects its box");
assert.deepEqual(selectWritten(elements, ["gone", "pinned"], ["a"]), [], "a deleted or locked element is not selected");
assert.deepEqual(selectWritten(elements, [], ["a"]), ["a"], "when it wrote nothing the selection stays");
{
  const one = sharedStyle(byIds(["a"]), DEFAULT_STYLE);
  assert.deepEqual(one, { strokeColor: "#1e1e1e", backgroundColor: "#a5d8ff", strokeWidth: 2, strokeStyle: "solid", edges: "round", opacity: 100 }, "one element shows its own style");
  const two = sharedStyle(byIds(["a", "b"]), { ...DEFAULT_STYLE, strokeColor: "#2f9e44" });
  assert.deepEqual(two, { strokeColor: "#2f9e44", backgroundColor: "transparent", strokeWidth: null, strokeStyle: "solid", edges: null, opacity: 100 },
    "where they differ, colours and opacity show the next new element's and the rest nothing; a shared value shows");
  assert.equal(sharedStyle(byIds(["a", "c"]), DEFAULT_STYLE).edges, "round", "an arrow's edges are left out of the shared edges");
}
{
  const hollow = parseScene(JSON.stringify({ elements: [{ id: "h", type: "rectangle", x: 0, y: 0, width: 100, height: 60, backgroundColor: "transparent" }] })).scene.elements;
  const at = (selected) => pressSelection(hollow, selected, { point: { x: 50, y: 30 }, zoom: 1, shift: false });
  assert.deepEqual([at([]).selected, at([]).kind], [[], "box"], "a press in the middle of an unfilled unlabelled box misses it and starts a box");
  assert.deepEqual([at(["h"]).selected, at(["h"]).kind, at(["h"]).hit], [["h"], "move", "h"], "the same press on it once selected keeps it, to move it");
}
console.log("select ok");
