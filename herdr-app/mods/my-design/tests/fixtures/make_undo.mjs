// Writes undo.excalidraw: made-up shapes drawn, moved, resized, restyled, layered and deleted by the pane's own edits, then undone and redone the way DesignFile does it, to check with `excalidraw render undo.excalidraw`.
// Expected: the blue box moved right, the ellipse resized and back after its delete was undone, the diamond red again after its restyle was undone and redone, and the diamond on top again after its send-to-back was undone.
// Run: node herdr-app/mods/my-design/tests/fixtures/make_undo.mjs herdr-app/mods/my-design/tests/fixtures/undo.excalidraw
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { DEFAULT_STYLE } from "../../build.js";
import { newDrag, dragTo, deleteElements, styleChanges } from "../../edit.js";
import { layerChanges } from "../../order.js";
import { grabAt } from "../../handles.js";
import { releaseChanges } from "../../erase.js";
import { parseScene } from "../../scene.js";
import { writeElements } from "../../write.js";
import { emptyHistory, recordEdit, stepChanges, afterUndo, afterRedo } from "../../history.js";

let text = JSON.stringify({ type: "excalidraw", version: 2, source: "my-design test", elements: [], appState: { viewBackgroundColor: "#ffffff" }, files: {} });
const io = { readTextFile: async () => text, writeTextFile: async (_path, next) => { text = next; } };
let history = emptyHistory();
const scene = () => parseScene(text).scene;
const raw = (id) => JSON.parse(text).elements.find((el) => el.id === id);

// As DesignFile.save and writeStep do: every write goes through writeElements, an edit is recorded, a step is written back and moved to the other stack.
async function edit(changes, layer = null) {
  history = recordEdit(history, await writeElements("/undo.excalidraw", changes, io, layer));
}
async function step(which) {
  const { changes, layer } = stepChanges(history[which].at(-1));
  const result = await writeElements("/undo.excalidraw", changes, io, layer);
  history = which === "undo" ? afterUndo(history, result) : afterRedo(history, result);
  return result.applied;
}
async function draw(kind, from, to, style = DEFAULT_STYLE) {
  const changes = releaseChanges(scene().raw, dragTo(newDrag(kind, [], from), to, 1), style, 1);
  await edit(changes);
  return changes[0].id;
}
async function move(ids, dx, dy) {
  const start = { x: 0, y: 0 };
  await edit(releaseChanges(scene().raw, dragTo(newDrag("move", ids, start), { x: dx, y: dy }, 1), DEFAULT_STYLE, 1));
}
// Presses the selection's handle at `press` and drags it by (dx, dy), as the pane's resize does.
async function resize(ids, press, dx, dy) {
  const grab = grabAt(scene().elements.filter((el) => ids.includes(el.id)), press, 1);
  assert.ok(grab, "the press grabs a handle");
  const drag = { kind: grab.kind, ids, start: press, at: { x: press.x + dx, y: press.y + dy }, points: [press], ...grab, shift: false, alt: false };
  await edit(releaseChanges(scene().raw, drag, DEFAULT_STYLE, 1));
}

const box = await draw("rectangle", { x: 0, y: 0 }, { x: 120, y: 80 }, { ...DEFAULT_STYLE, strokeColor: "#1971c2" });
const ellipse = await draw("ellipse", { x: 0, y: 140 }, { x: 100, y: 200 });
const diamond = await draw("diamond", { x: 60, y: 40 }, { x: 200, y: 160 });
await move([box], 200, 0);
await resize([ellipse], { x: 100, y: 200 }, 60, 40);
await edit(styleChanges(scene().raw, diamond, { strokeColor: "#e03131", backgroundColor: "#ffc9c9" }));
await edit(layerChanges(scene().raw, [diamond], "back"), { ids: [diamond], move: "back" });
assert.deepEqual(scene().raw.map((el) => el.id), [diamond, box, ellipse], "the diamond went to the back");
await edit(deleteElements(scene().raw, [ellipse]));
assert.equal(raw(ellipse).isDeleted, true, "the ellipse was deleted");

assert.deepEqual(await step("undo"), [ellipse], "undo 1 brings the ellipse back");
assert.deepEqual(await step("undo"), [diamond], "undo 2 puts the diamond back on top");
assert.deepEqual(await step("undo"), [diamond], "undo 3 takes the diamond's colours off");
assert.equal(raw(diamond).strokeColor, DEFAULT_STYLE.strokeColor, "the diamond has its old stroke");
assert.deepEqual(await step("redo"), [diamond], "redo 1 gives the diamond its colours again");

const live = scene().raw;
assert.deepEqual(live.map((el) => el.id), [box, ellipse, diamond], "the diamond is on top again");
assert.deepEqual([raw(box).x, raw(box).y], [200, 0], "the box stayed moved");
assert.deepEqual([raw(ellipse).width, raw(ellipse).height, raw(ellipse).isDeleted], [160, 100, false], "the ellipse is back, resized");
assert.deepEqual([raw(diamond).strokeColor, raw(diamond).backgroundColor], ["#e03131", "#ffc9c9"], "the diamond is red");
assert.deepEqual([history.undo.length, history.redo.length], [6, 2], "six steps to undo, and the send-to-back and the delete to redo");

writeFileSync(process.argv[2], text);
console.log(`wrote ${process.argv[2]}`);
