import assert from "node:assert/strict";
import { createArrow, edgePoint, followEnd, shapeAt, pointAlong } from "../arrows.js";
import { DEFAULT_STYLE } from "../build.js";

// The house style in one stroke colour.
const ink = (strokeColor) => ({ ...DEFAULT_STYLE, strokeColor });

const shape = (id, type, x, y, extra = {}) => ({ id, type, x, y, width: 100, height: 60, boundElements: null, ...extra });
const left = shape("left", "rectangle", 0, 0, { boundElements: [{ type: "text", id: "t" }] });
const right = shape("right", "ellipse", 300, 0);
const near = (a, b) => Math.abs(a - b) < 1e-9;

assert.equal(shapeAt([left, right], { x: 50, y: 30 }).id, "left", "an end inside an unfilled box is over that shape");
assert.equal(shapeAt([left, right], { x: 200, y: 30 }), null, "an end on empty space is over no shape");
assert.equal(shapeAt([left, shape("top", "diamond", 20, 10)], { x: 50, y: 30 }).id, "top", "of overlapping shapes the topmost is found");

{
  const p = edgePoint(left, { x: 500, y: 30 });
  assert.deepEqual(p, { x: 106, y: 30 }, "the edge point of a box is on its side, 6 further out");
  const q = edgePoint(right, { x: 350, y: -100 });
  assert.ok(q.x === 350 && near(q.y, -6), "the edge point of an ellipse is on its curve, 6 further out");
  const d = edgePoint(shape("d", "diamond", 0, 0), { x: 100, y: 60 });
  const gap = 6 / Math.hypot(50, 30);
  assert.ok(near(d.x, 75 + 50 * gap) && near(d.y, 45 + 30 * gap), "the edge point of a diamond is on its slanted side, 6 further out");
}
{
  const [arrow, ...shapes] = createArrow([left, right], { x: 50, y: 30 }, { x: 350, y: 30 }, ink("#1e1e1e"));
  assert.deepEqual([arrow.x, arrow.y, arrow.points], [106, 30, [[0, 0], [188, 0]]], "an arrow between two shapes runs from outline to outline");
  assert.deepEqual(arrow.startBinding, { elementId: "left", mode: "orbit", fixedPoint: [1.06, 0.5] }, "its start binds to the shape it started in");
  assert.equal(arrow.endBinding.elementId, "right", "its end binds to the shape it ended in");
  assert.deepEqual(shapes.map((s) => s.boundElements), [[{ type: "text", id: "t" }, { id: arrow.id, type: "arrow" }], [{ id: arrow.id, type: "arrow" }]], "both shapes list the arrow and keep what they listed");
}
{
  const [arrow, ...shapes] = createArrow([left], { x: 200, y: 200 }, { x: 250, y: 250 }, ink("#1e1e1e"));
  assert.deepEqual([arrow.startBinding, arrow.endBinding, shapes.length, arrow.x, arrow.points[1]], [null, null, 0, 200, [50, 50]], "an arrow on empty space binds nothing and ends where the drag did");
  const [inside] = createArrow([left], { x: 10, y: 10 }, { x: 90, y: 50 }, ink("#1e1e1e"));
  assert.equal(inside.startBinding, null, "an arrow drawn inside one shape binds nothing");
}
{
  const straight = { x: 0, y: 0, points: [[0, 0], [100, 0]], elbowed: false };
  assert.deepEqual(followEnd(straight, "end", 10, 20).points, [[0, 0], [110, 20]], "a straight arrow's end moves with its shape");
  const moved = followEnd(straight, "start", 10, 20);
  assert.deepEqual([moved.x, moved.y, moved.points, moved.width, moved.height], [10, 20, [[0, 0], [90, -20]], 90, 20], "moving the start keeps points[0] at the arrow's position");
}
{
  const elbow = { x: 0, y: 0, elbowed: true, points: [[0, 0], [50, 0], [50, 80], [120, 80]] };
  const moved = followEnd(elbow, "end", 30, 10);
  assert.deepEqual(moved.points, [[0, 0], [50, 0], [50, 90], [150, 90]], "an elbow arrow's last bend moves across with its end, so every segment stays straight");
  const start = followEnd(elbow, "start", 5, 7);
  assert.deepEqual(start.points.map(([x, y]) => [x + start.x, y + start.y]), [[5, 7], [50, 7], [50, 80], [120, 80]], "the first bend moves with a moved start");
  const single = followEnd({ x: 0, y: 0, elbowed: true, points: [[0, 0], [100, 0]] }, "end", 0, 40);
  assert.deepEqual(single.points, [[0, 0], [50, 0], [50, 40], [100, 40]], "a one-segment elbow arrow gets a bend halfway when its end moves sideways");
}
assert.deepEqual(pointAlong([[0, 0], [0, 40], [60, 40]], 0.5), { x: 10, y: 40 }, "a label's place is measured along the arrow by length");
console.log("arrows ok");
