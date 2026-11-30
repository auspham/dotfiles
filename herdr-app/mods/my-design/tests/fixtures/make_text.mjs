// Writes text.excalidraw: made-up labels and texts typed through the pane's own editing, to check with `excalidraw render text.excalidraw` that Excalidraw draws the same wrapped lines and grown boxes.
// Run: node herdr-app/mods/my-design/tests/fixtures/make_text.mjs herdr-app/mods/my-design/tests/fixtures/text.excalidraw
import { writeFileSync } from "node:fs";
import { newRectangle, newDiamond, newEllipse, DEFAULT_STYLE } from "../../build.js";
import { createArrow } from "../../arrows.js";
import { enterEditor, textToolEditor, editChanges } from "../../editing.js";
import { applyChanges } from "../../scene.js";

let scene = { raw: [], elements: [], background: "#ffffff" };
const add = (changes) => { scene = applyChanges(scene, changes); return changes; };
// Selects the element and presses Enter, as the person would, then types the text and saves.
const type = (id, text) => add(editChanges(scene.raw, enterEditor(scene.raw, id, DEFAULT_STYLE), text));
const click = (point, text) => add(editChanges(scene.raw, textToolEditor(scene.raw, null, { point, zoom: 1, noLabel: false }, DEFAULT_STYLE), text));

const box = add([newRectangle({ x: 0, y: 0, width: 160, height: 60 }, DEFAULT_STYLE)])[0];
type(box.id, "Ask the coordinator to review the drawing");
const ellipse = add([newEllipse({ x: 220, y: 0, width: 180, height: 80 }, DEFAULT_STYLE)])[0];
type(ellipse.id, "Wait for the answer");
const diamond = add([newDiamond({ x: 460, y: 0, width: 200, height: 100 }, DEFAULT_STYLE)])[0];
type(diamond.id, "Approved?");
const lines = add([newRectangle({ x: 0, y: 260, width: 200, height: 60 }, DEFAULT_STYLE)])[0];
type(lines.id, "one\ntwo, typed on their own lines");
const arrow = add(createArrow(scene.raw, { x: 260, y: 300 }, { x: 560, y: 300 }, DEFAULT_STYLE))[0];
type(arrow.id, "a long arrow label that wraps at its room");
click({ x: 0, y: 420 }, "A free text\nover three lines\nwith the widest one in the middle");
click({ x: 460, y: 420 }, "well-known f(a)[b]");
writeFileSync(process.argv[2], JSON.stringify({ type: "excalidraw", version: 2, source: "my-design text check", elements: scene.raw, appState: { viewBackgroundColor: "#ffffff" }, files: {} }, null, 2));
