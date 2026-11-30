// Writes tools.excalidraw: a made-up diagram drawn with the pane's own element builders and edits, to check with `excalidraw render tools.excalidraw`.
// Run: node herdr-app/mods/my-design/tests/fixtures/make_tools.mjs herdr-app/mods/my-design/tests/fixtures/tools.excalidraw
import { writeFileSync } from "node:fs";
import { newRectangle, newText, newArrow, DEFAULT_STYLE } from "../../build.js";
import { createArrow } from "../../arrows.js";
import { moveElements, deleteElements, dragChanges } from "../../edit.js";
import { setLabel } from "../../editing.js";
import { applyChanges } from "../../scene.js";

// The house style in one stroke colour.
const ink = (strokeColor) => ({ ...DEFAULT_STYLE, strokeColor });

let scene = { raw: [], elements: [], background: "#ffffff" };
const add = (changes) => { scene = applyChanges(scene, changes); return changes; };
const get = (id) => scene.raw.find((e) => e.id === id);

const a = add([newRectangle({ x: 0, y: 0, width: 160, height: 70 }, ink("#1e1e1e"))])[0];
add(setLabel(scene.raw, a, "Request", ink("#1e1e1e")));
const b = add(dragChanges(scene.raw, { kind: "rectangle", start: { x: 520, y: 140 }, at: { x: 340, y: 60 } }, ink("#1971c2")))[0];
add(setLabel(scene.raw, get(b.id), "Handle it", ink("#1971c2")));
const ab = add(createArrow(scene.raw, { x: 80, y: 35 }, { x: 430, y: 100 }, ink("#2f9e44")))[0];
add(setLabel(scene.raw, get(ab.id), "calls", ink("#2f9e44")));
// Move box b down and right: the bound arrow end and the arrow label follow.
add(moveElements(scene.raw, [b.id], 60, 80));
// Free left-aligned text, with a thin red marker line at x + width to check the measured width against the ink.
const t = add([newText({ x: 0, y: 260 }, "Comic Shanns width check: 0123456789", ink("#1e1e1e"))])[0];
add([{ ...newArrow({ x: t.x + t.width, y: 250 }, { x: t.x + t.width, y: 300 }, ink("#e03131")), endArrowhead: null, strokeWidth: 1 }]);
add([{ ...newArrow({ x: t.x, y: 250 }, { x: t.x, y: 300 }, ink("#e03131")), endArrowhead: null, strokeWidth: 1 }]);
const t2 = add([newText({ x: 0, y: 320 }, "two lines\nof text", ink("#1e1e1e"))])[0];
add([newRectangle({ x: t2.x, y: t2.y, width: t2.width, height: t2.height }, ink("#e03131"))].map((r) => ({ ...r, strokeWidth: 1, roundness: null })));
// An elbow arrow (as the CLI draws them) bound to a box, then the box moved: the bend follows.
const c = add([newRectangle({ x: 700, y: 0, width: 120, height: 60 }, ink("#1e1e1e"))])[0];
const d = add([newRectangle({ x: 900, y: 120, width: 120, height: 60 }, ink("#1e1e1e"))])[0];
const elbow = { ...newArrow({ x: 826, y: 30 }, { x: 894, y: 150 }, ink("#1e1e1e")), elbowed: true,
  points: [[0, 0], [34, 0], [34, 120], [68, 120]], width: 68, height: 120,
  startBinding: { elementId: c.id, mode: "orbit", fixedPoint: [1.05, 0.5] }, endBinding: { elementId: d.id, mode: "orbit", fixedPoint: [-0.05, 0.5] } };
add([elbow, { ...get(c.id), boundElements: [{ id: elbow.id, type: "arrow" }] }, { ...get(d.id), boundElements: [{ id: elbow.id, type: "arrow" }] }]);
add(moveElements(scene.raw, [d.id], 40, 100));
// A box that was deleted with its label: it must not render.
const gone = add([newRectangle({ x: 700, y: 300, width: 100, height: 50 }, ink("#e03131"))])[0];
add(setLabel(scene.raw, get(gone.id), "deleted", ink("#e03131")));
let deleted = deleteElements(scene.raw, [gone.id]);
// The new tools: a labelled diamond and ellipse, a line between them that binds to neither, and an arrow into the ellipse.
const dia = add(dragChanges(scene.raw, { kind: "diamond", start: { x: 0, y: 420 }, at: { x: 180, y: 540 } }, ink("#1971c2")))[0];
add(setLabel(scene.raw, get(dia.id), "Decide", ink("#1971c2")));
const ell = add(dragChanges(scene.raw, { kind: "ellipse", start: { x: 360, y: 430 }, at: { x: 540, y: 530 } }, ink("#2f9e44")))[0];
add(setLabel(scene.raw, get(ell.id), "Done", ink("#2f9e44")));
add(dragChanges(scene.raw, { kind: "line", start: { x: 90, y: 480 }, at: { x: 450, y: 480 } }, ink("#1e1e1e")));
add(createArrow(scene.raw, { x: 450, y: 650 }, { x: 450, y: 480 }, ink("#e03131")));
// Erased with the eraser: a labelled box and an arrow bound to it, both must not render, and the ellipse must lose the arrow.
const er = add([newRectangle({ x: 700, y: 440 }, ink("#e03131"))].map((r) => ({ ...r, width: 120, height: 60 })))[0];
add(setLabel(scene.raw, get(er.id), "erased", ink("#e03131")));
const erArrow = add(createArrow(scene.raw, { x: 760, y: 470 }, { x: 450, y: 480 }, ink("#e03131")))[0];
const erased = deleteElements(scene.raw, [erArrow.id, er.id]);
deleted = [...deleted, ...erased];
const all = scene.raw.map((e) => deleted.find((g) => g.id === e.id) ?? e);
writeFileSync(process.argv[2], JSON.stringify({ type: "excalidraw", version: 2, source: "my-design tools check", elements: all, appState: { viewBackgroundColor: "#ffffff" }, files: {} }, null, 2));
