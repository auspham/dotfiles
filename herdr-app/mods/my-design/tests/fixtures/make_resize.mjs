// Writes resize.excalidraw: made-up shapes, a labelled box, texts and a multi-selection resized by the pane's own handles, and an arrow whose end was dragged onto another shape, to check with `excalidraw render resize.excalidraw` that Excalidraw draws them, bindings included.
// Run: node herdr-app/mods/my-design/tests/fixtures/make_resize.mjs herdr-app/mods/my-design/tests/fixtures/resize.excalidraw
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { newRectangle, newDiamond, newEllipse, newFreedraw, DEFAULT_STYLE } from "../../build.js";
import { createArrow } from "../../arrows.js";
import { enterEditor, textToolEditor, editChanges } from "../../editing.js";
import { grabAt } from "../../handles.js";
import { releaseChanges } from "../../erase.js";
import { applyChanges } from "../../scene.js";

let scene = { raw: [], elements: [], background: "#ffffff" };
const add = (changes) => { scene = applyChanges(scene, changes); return changes; };
const find = (id) => scene.raw.find((el) => el.id === id);
const type = (id, text) => add(editChanges(scene.raw, enterEditor(scene.raw, id, DEFAULT_STYLE), text));
const click = (point, text) => add(editChanges(scene.raw, textToolEditor(scene.raw, null, { point, zoom: 1, noLabel: false }, DEFAULT_STYLE), text));
// Presses where the person would, on the selection's handle or point, then drags by (dx, dy) with these keys and lets go.
function drag(ids, press, dx, dy, keys = {}) {
  const grab = grabAt(scene.elements.filter((el) => ids.includes(el.id)), press, 1);
  assert.ok(grab, `a press at ${press.x}, ${press.y} grabs a handle`);
  const at = { x: press.x + dx, y: press.y + dy };
  return add(releaseChanges(scene.raw, { kind: grab.kind, ids, start: press, at, points: [press], ...grab, shift: false, alt: false, ...keys }, DEFAULT_STYLE, 1));
}
// Both sides of a binding: the arrow's end names the shape, and the shape lists the arrow.
function assertBound(arrowId, end, shapeId) {
  assert.equal(find(arrowId)[`${end}Binding`]?.elementId ?? null, shapeId, `${arrowId}'s ${end} is bound to ${shapeId}`);
  if (shapeId) assert.ok(find(shapeId).boundElements.some((b) => b.id === arrowId), `${shapeId} lists ${arrowId}`);
}

// Row 1: a box grown by its bottom-right corner, an ellipse by its right side with Shift, a diamond from its centre with Alt, a pen stroke flipped over its left side.
const box = add([newRectangle({ x: 0, y: 0, width: 100, height: 60 }, DEFAULT_STYLE)])[0];
drag([box.id], { x: 104, y: 64 }, 60, 40);
const ellipse = add([newEllipse({ x: 220, y: 0, width: 100, height: 60 }, DEFAULT_STYLE)])[0];
drag([ellipse.id], { x: 324, y: 30 }, 50, 0, { shift: true });
const diamond = add([newDiamond({ x: 440, y: 20, width: 100, height: 60 }, DEFAULT_STYLE)])[0];
drag([diamond.id], { x: 544, y: 84 }, 20, 20, { alt: true });
const pen = add([newFreedraw([{ x: 660, y: 0 }, { x: 700, y: 40 }, { x: 740, y: 10 }], DEFAULT_STYLE)])[0];
drag([pen.id], { x: 744, y: 20 }, -120, 0);

// Row 2: a labelled box made narrower, so its label wraps and it grows taller, with arrows bound to it from a box on each side.
const card = add([newRectangle({ x: 200, y: 260, width: 240, height: 60 }, DEFAULT_STYLE)])[0];
type(card.id, "Ask the coordinator to review it");
const left = add([newRectangle({ x: 0, y: 260, width: 100, height: 60 }, DEFAULT_STYLE)])[0];
const right = add([newRectangle({ x: 560, y: 260, width: 100, height: 60 }, DEFAULT_STYLE)])[0];
const into = add(createArrow(scene.raw, { x: 50, y: 290 }, { x: 320, y: 290 }, DEFAULT_STYLE))[0];
const out = add(createArrow(scene.raw, { x: 320, y: 290 }, { x: 610, y: 290 }, DEFAULT_STYLE))[0];
drag([card.id], { x: 444, y: 290 }, -100, 0);
assert.ok(find(card.id).height > 60, "the narrower box grew to hold its wrapped label");
assertBound(into.id, "end", card.id);
assertBound(out.id, "start", card.id);

// Row 3: a text scaled by its corner, and one wrapped by its right side.
const big = click({ x: 0, y: 480 }, "Scaled up");
drag([big[0].id], { x: big[0].x + big[0].width + 4, y: big[0].y + big[0].height + 4 }, 100, 0);
assert.ok(find(big[0].id).fontSize > 20, "the corner scaled the text's font");
const wrapped = click({ x: 400, y: 480 }, "A free text wrapped by its side");
drag([wrapped[0].id], { x: wrapped[0].x + wrapped[0].width + 4, y: wrapped[0].y + 10 }, -200, 0);
assert.ok(find(wrapped[0].id).text.includes("\n") && find(wrapped[0].id).autoResize === false, "the side wrapped the text and fixed its width");

// Row 4: two boxes joined by an arrow, scaled together by the bottom-right corner, the arrow left out so it follows.
const a = add([newRectangle({ x: 0, y: 700, width: 100, height: 60 }, DEFAULT_STYLE)])[0];
type(a.id, "From");
const b = add([newRectangle({ x: 220, y: 700, width: 100, height: 60 }, DEFAULT_STYLE)])[0];
const ab = add(createArrow(scene.raw, { x: 50, y: 730 }, { x: 270, y: 730 }, DEFAULT_STYLE))[0];
drag([a.id, b.id], { x: 326, y: 766 }, 160, 60);
assertBound(ab.id, "start", a.id);
assertBound(ab.id, "end", b.id);

// Row 5: an arrow from one box to another whose end is dragged onto a third.
const p = add([newRectangle({ x: 0, y: 1000, width: 100, height: 60 }, DEFAULT_STYLE)])[0];
const q = add([newRectangle({ x: 300, y: 1000, width: 100, height: 60 }, DEFAULT_STYLE)])[0];
const r = add([newEllipse({ x: 300, y: 1160, width: 120, height: 70 }, DEFAULT_STYLE)])[0];
const pq = add(createArrow(scene.raw, { x: 50, y: 1030 }, { x: 350, y: 1030 }, DEFAULT_STYLE))[0];
const end = { x: pq.x + pq.points[1][0], y: pq.y + pq.points[1][1] };
drag([pq.id], end, 360 - end.x, 1195 - end.y);
assertBound(pq.id, "start", p.id);
assertBound(pq.id, "end", r.id);
assert.ok(!find(q.id).boundElements.some((el) => el.id === pq.id), "the box the end left no longer lists the arrow");

writeFileSync(process.argv[2], JSON.stringify({ type: "excalidraw", version: 2, source: "my-design resize check", elements: scene.raw, appState: { viewBackgroundColor: "#ffffff" }, files: {} }, null, 2));
