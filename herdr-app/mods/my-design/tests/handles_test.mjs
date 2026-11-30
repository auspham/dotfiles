import assert from "node:assert/strict";
import { resizeFrame, cornerRects, sideRects, handleAt, handlePoint, grabAt } from "../handles.js";

const box = { id: "box", type: "rectangle", x: 100, y: 100, width: 200, height: 100 };
const note = { id: "note", type: "text", x: 400, y: 100, width: 50, height: 25 };
const arrow = { id: "arrow", type: "arrow", x: 0, y: 0, width: 50, height: 0, points: [[0, 0], [50, 0]] };

{
  const frame = resizeFrame([box]);
  assert.deepEqual(frame, { box: { x: 100, y: 100, width: 200, height: 100 }, margin: 2 }, "one shape's handles go around its own box");
  const c = cornerRects(frame, 1);
  assert.deepEqual(c.nw, { x: 92, y: 92, width: 8, height: 8 }, "the top-left square is 8 px, centred on the outline 4 px outside the corner");
  assert.deepEqual(c.se, { x: 300, y: 200, width: 8, height: 8 }, "the bottom-right square mirrors it");
  assert.deepEqual(cornerRects(frame, 2).nw, { x: 96, y: 96, width: 4, height: 4 }, "at zoom 2 the square is half as big in the scene, so the same on screen");
  const s = sideRects(frame, 1);
  assert.deepEqual(s.n, { x: 92, y: 92, width: 216, height: 8 }, "the top side is grabbed 4 px either side of the outline");
  assert.deepEqual(s.e, { x: 300, y: 92, width: 8, height: 116 }, "and so is the right side");
}
{
  const several = resizeFrame([box, note]);
  assert.deepEqual(several, { box: { x: 100, y: 100, width: 350, height: 100 }, margin: 4 }, "several share the box around them all");
  assert.deepEqual(cornerRects(several, 1).nw, { x: 90, y: 90, width: 8, height: 8 }, "whose corners sit 2 px further out, as Excalidraw's");
  assert.equal(resizeFrame([arrow]), null, "an arrow by itself has no resize handles");
  assert.equal(resizeFrame([{ ...arrow, elbowed: true }]), null, "nor an elbow arrow");
  assert.equal(resizeFrame([]), null, "nor an empty selection");
}
{
  const frame = resizeFrame([box]);
  assert.equal(handleAt(frame, { x: 96, y: 96 }, 1), "nw", "the top-left square");
  assert.equal(handleAt(frame, { x: 304, y: 150 }, 1), "e", "the strip along the right side");
  assert.equal(handleAt(frame, { x: 200, y: 98 }, 1), "n", "the strip along the top");
  assert.equal(handleAt(frame, { x: 200, y: 150 }, 1), null, "inside the shape is no handle");
  assert.equal(handleAt(frame, { x: 200, y: 80 }, 1), null, "nor well outside it");
  assert.deepEqual(handlePoint(frame.box, "sw"), { x: 100, y: 200 }, "a corner's own point is the corner");
  assert.deepEqual(handlePoint(frame.box, "n"), { x: 200, y: 100 }, "a side's is its middle");
}
{
  assert.deepEqual(grabAt([box], { x: 305, y: 204 }, 1), { kind: "resize", handle: "se", offset: { x: 5, y: 4 } }, "a press on a handle grabs it, offset from its corner");
  assert.equal(grabAt([box], { x: 200, y: 150 }, 1), null, "a press inside grabs nothing, so it selects or moves");
  assert.equal(grabAt([{ ...box, locked: true }], { x: 305, y: 204 }, 1), null, "a locked element has no handles");
}
console.log("handles ok");
