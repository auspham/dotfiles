// Writes switch.excalidraw: made-up shapes and lines switched through the pane's own Tab switch, to check with `excalidraw render switch.excalidraw` that labels still fit and bound arrows still meet the new outlines.
// Run: node herdr-app/mods/my-design/tests/fixtures/make_switch.mjs herdr-app/mods/my-design/tests/fixtures/switch.excalidraw
import { writeFileSync } from "node:fs";
import { newRectangle, newDiamond, newLine, DEFAULT_STYLE } from "../../build.js";
import { createArrow, binding } from "../../arrows.js";
import { enterEditor, editChanges } from "../../editing.js";
import { conversionKind, remember, switchChanges } from "../../convert.js";
import { applyChanges } from "../../scene.js";

let scene = { raw: [], elements: [], background: "#ffffff" };
const add = (changes) => { scene = applyChanges(scene, changes); return changes; };
const type = (id, text) => add(editChanges(scene.raw, enterEditor(scene.raw, id, DEFAULT_STYLE), text));
// Opens the row on the selection, then steps it through the types given, as Tab and the row's buttons do.
function switchThrough(ids, types) {
  let memory = remember({ kind: conversionKind(scene.raw, ids), fontSizes: {}, linear: {} }, scene.raw, ids);
  for (const t of types) {
    add(switchChanges(scene.raw, ids, memory, t));
    memory = remember(memory, scene.raw, ids);
  }
}

const box = add([newRectangle({ x: 0, y: 0, width: 200, height: 80 }, DEFAULT_STYLE)])[0];
type(box.id, "Ask the coordinator to review the drawing");
const target = add([newRectangle({ x: 400, y: 0, width: 160, height: 80 }, { ...DEFAULT_STYLE, backgroundColor: "#a5d8ff" })])[0];
type(target.id, "Review");
const arrow = add(createArrow(scene.raw, { x: 150, y: 40 }, { x: 480, y: 40 }, DEFAULT_STYLE))[0];
type(arrow.id, "asks");
switchThrough([box.id], ["diamond"]);
switchThrough([target.id], ["ellipse"]);

// A box whose arrow is bound near a corner, stepped through a diamond to an ellipse, so that end moves onto each new outline.
const corner = add([newRectangle({ x: 0, y: 260, width: 120, height: 120 }, DEFAULT_STYLE)])[0];
const end = add([newDiamond({ x: 300, y: 260, width: 120, height: 120 }, DEFAULT_STYLE)])[0];
const from = { x: 126, y: 386 }, to = { x: 294, y: 320 };
const tied = { ...createArrow([], from, to, DEFAULT_STYLE)[0], startBinding: binding(corner, from), endBinding: binding(end, to) };
add([tied, ...[corner, end].map((s) => ({ ...s, boundElements: [{ id: tied.id, type: "arrow" }] }))]);
switchThrough([corner.id, end.id], ["diamond", "ellipse"]);

const zigzag = add([{ ...newLine({ x: 0, y: 500 }, { x: 200, y: 560 }, DEFAULT_STYLE), points: [[0, 0], [80, 10], [120, 60], [200, 60]], width: 200, height: 60 }])[0];
switchThrough([zigzag.id], ["elbowArrow"]);
const curve = add([{ ...newLine({ x: 300, y: 500 }, { x: 500, y: 560 }, DEFAULT_STYLE), points: [[0, 0], [100, 60], [200, 0]], width: 200, height: 60 }])[0];
switchThrough([curve.id], ["sharpArrow", "curvedArrow"]);
writeFileSync(process.argv[2], JSON.stringify({ type: "excalidraw", version: 2, source: "my-design switch check", elements: scene.raw, appState: { viewBackgroundColor: "#ffffff" }, files: {} }, null, 2));
