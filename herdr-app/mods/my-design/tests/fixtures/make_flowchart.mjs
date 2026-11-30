// Writes flowchart.excalidraw: a made-up flowchart grown with the pane's Cmd+Arrow handling, to check with `excalidraw render flowchart.excalidraw`.
// Expected: "Start" with "Fetch" right of it; three nodes in a column right of "Fetch", each joined by an elbow arrow bending halfway across the gap; a diamond "Valid?" with two diamonds below it;
// an ellipse "Done" with one ellipse above it. "Start" was nudged 5 right after, and its arrow's start followed. Every arrow is bound at both ends and listed by both nodes.
// Run: node herdr-app/mods/my-design/tests/fixtures/make_flowchart.mjs herdr-app/mods/my-design/tests/fixtures/flowchart.excalidraw
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { newRectangle, newDiamond, newEllipse, DEFAULT_STYLE } from "../../build.js";
import { enterEditor, editChanges } from "../../editing.js";
import { arrowKeyAction, arrowKey, releaseModifiers } from "../../arrowkeys.js";
import { parseScene } from "../../scene.js";
import { writeElements } from "../../write.js";

let text = JSON.stringify({ type: "excalidraw", version: 2, source: "my-design test", elements: [], appState: { viewBackgroundColor: "#ffffff" }, files: {} });
const io = { readTextFile: async () => text, writeTextFile: async (_path, next) => { text = next; } };
const raw = () => parseScene(text).scene.raw;
const edit = async (changes) => writeElements("/flowchart.excalidraw", changes, io);
const label = async (id, words) => edit(editChanges(raw(), enterEditor(raw(), id, DEFAULT_STYLE), words));

// The pane as arrowkeys.js sees it, its writes collected and made after each key.
const pane = { scene: null, selected: [], flowchart: null, writes: [], doc: { edit: (changes) => pane.writes.push(changes) } };
const NONE = { control: false, platform: false, alt: false, shift: false, function: false };
const cx = { notify() {} };
async function press(key, mods) {
  pane.scene = { raw: raw() };
  arrowKey(pane, arrowKeyAction({ key, modifiers: { ...NONE, ...mods } }, pane.selected.length), cx);
  for (const changes of pane.writes.splice(0)) await edit(changes);
}
async function letGo() {
  releaseModifiers(pane, NONE, cx);
  for (const changes of pane.writes.splice(0)) await edit(changes);
}
// Holds Cmd, presses the arrow `times` times, lets go; returns the nodes it added.
async function grow(from, key, times) {
  const before = new Set(raw().map((el) => el.id));
  pane.selected = [from];
  for (let i = 0; i < times; i++) await press(key, { platform: true });
  assert.equal(raw().length, before.size, "nothing is written while Cmd is held");
  await letGo();
  return raw().filter((el) => !before.has(el.id) && el.type !== "arrow");
}

const start = newRectangle({ x: 0, y: 0, width: 160, height: 80 }, DEFAULT_STYLE);
const valid = newDiamond({ x: 0, y: 400, width: 160, height: 100 }, DEFAULT_STYLE);
const done = newEllipse({ x: 900, y: 450, width: 140, height: 80 }, DEFAULT_STYLE);
await edit([start, valid, done]);
await label(start.id, "Start");
await label(valid.id, "Valid?");
await label(done.id, "Done");

const [fetch] = await grow(start.id, "right", 1);
assert.deepEqual(pane.selected, [fetch.id], "letting go selects the new node");
await label(fetch.id, "Fetch");
const column = await grow(fetch.id, "right", 3);
for (const [node, words] of column.map((n, i) => [n, ["Parse", "Cache", "Retry"][i]])) await label(node.id, words);
const below = await grow(valid.id, "down", 2);
for (const [node, words] of below.map((n, i) => [n, ["Yes", "No"][i]])) await label(node.id, words);
const [above] = await grow(done.id, "up", 1);
await label(above.id, "Log");

pane.selected = [start.id];
await press("right", { shift: true });
const moved = raw().find((el) => el.id === start.id);
assert.equal(moved.x, 5, "Shift+Right nudged Start by 5");

const all = raw(), find = (id) => all.find((el) => el.id === id);
for (const arrow of all.filter((el) => el.type === "arrow")) {
  for (const end of ["startBinding", "endBinding"]) {
    const node = find(arrow[end].elementId);
    assert.ok(node.boundElements.some((b) => b.id === arrow.id), `${node.id} lists the arrow bound to it`);
  }
  const pts = arrow.points;
  for (let i = 1; i < pts.length; i++) assert.ok(pts[i][0] === pts[i - 1][0] || pts[i][1] === pts[i - 1][1], "every elbow segment is straight across or down");
}
assert.equal(all.filter((el) => el.type === "arrow").length, 7, "seven links");
const startArrow = all.find((el) => el.type === "arrow" && el.startBinding.elementId === start.id);
assert.equal(startArrow.x, 5 + 160 + 6, "the nudged Start's arrow starts 6 past its new side");

writeFileSync(process.argv[2], text);
console.log(`wrote ${process.argv[2]}`);
