import assert from "node:assert/strict";
import { resizedBox } from "../cardsize.js";

const pane = { width: 800, height: 600 };
const box = { x: 100, y: 50, width: 320, height: 300 };
const drag = (dx, dy) => resizedBox(box, { from: { x: 420, y: 350 }, to: { x: 420 + dx, y: 350 + dy } }, pane);

assert.deepEqual(drag(80, 40), { x: 100, y: 50, width: 400, height: 340 }, "dragging the grip right and down grows the card and keeps its top-left corner");
assert.deepEqual(drag(-30, -20), { x: 100, y: 50, width: 290, height: 280 }, "dragging left and up shrinks it");
assert.deepEqual(drag(-200, -400), { x: 100, y: 50, width: 260, height: 160 }, "it stops at 260 wide and 160 tall");
assert.deepEqual(drag(900, 900), { x: 100, y: 50, width: 684, height: 534 }, "it stops at the pane's right and bottom edges, a gap short of them");
assert.deepEqual(resizedBox({ ...box, x: 16, y: 16 }, { from: { x: 0, y: 0 }, to: { x: 900, y: 900 } }, pane), { x: 16, y: 16, width: 768, height: 568 }, "a card at the pane's corner grows to the pane less its margin");
assert.deepEqual(resizedBox(box, { from: { x: 0, y: 0 }, to: { x: 0, y: 0 } }, { width: 200, height: 100 }), { x: 100, y: 50, width: 260, height: 160 }, "in a pane too small for the minimum, the minimum holds");
