import assert from "node:assert/strict";
import { pointChanges } from "../points.js";
import { grabAt, pointedElement } from "../handles.js";
import { edgePoint } from "../arrows.js";

// A made-up drag of point `index` of `id` to `at`, pressed right on the point.
const drag = (id, index, at) => ({ kind: "point", ids: [id], index, start: at, at, points: [at], offset: { x: 0, y: 0 } });
const byId = (changes) => Object.fromEntries(changes.map((el) => [el.id, el]));
const ends = (el) => [[el.x + el.points[0][0], el.y + el.points[0][1]], [el.x + el.points.at(-1)[0], el.y + el.points.at(-1)[1]]];

// Box "a" -> box "b" by a labelled arrow, a box "c" below, and a three-point line.
const a = { id: "a", type: "rectangle", x: 0, y: 0, width: 100, height: 60, boundElements: [{ id: "ab", type: "arrow" }] };
const b = { id: "b", type: "rectangle", x: 300, y: 0, width: 100, height: 60, boundElements: [{ id: "ab", type: "arrow" }] };
const c = { id: "c", type: "ellipse", x: 300, y: 200, width: 100, height: 60, boundElements: null };
const ab = {
  id: "ab", type: "arrow", x: 106, y: 30, width: 188, height: 0, points: [[0, 0], [188, 0]], elbowed: false, boundElements: [{ type: "text", id: "ab-label" }],
  startBinding: { elementId: "a", mode: "orbit", fixedPoint: [1.06, 0.5] }, endBinding: { elementId: "b", mode: "orbit", fixedPoint: [-0.06, 0.5] },
};
const abLabel = { id: "ab-label", type: "text", x: 189, y: 17.5, width: 22, height: 25, text: "go", originalText: "go", fontSize: 20, lineHeight: 1.25, containerId: "ab" };
const line = { id: "line", type: "line", x: 0, y: 400, width: 200, height: 50, points: [[0, 0], [100, 50], [200, 0]] };
const diagram = [a, b, c, ab, abLabel, line];

{
  assert.deepEqual(grabAt([ab], { x: 290, y: 33 }, 1), { kind: "point", index: 1, offset: { x: -4, y: 3 } }, "a press near an arrow's point grabs that point");
  assert.equal(grabAt([ab], { x: 200, y: 30 }, 1), null, "a press on its line grabs nothing, so it moves the arrow");
  assert.equal(grabAt([ab], { x: 288, y: 30 }, 1).index, 1, "6 away is a grab at zoom 1");
  assert.equal(grabAt([ab], { x: 288, y: 30 }, 2), null, "the reach is in screen px, so it shrinks in the scene as the view zooms in");
  assert.equal(pointedElement([{ ...ab, elbowed: true }]), null, "an elbow arrow has no point handles");
  assert.equal(pointedElement([ab, line]), null, "nor do arrows in a multi-selection");
}
{
  const d = byId(pointChanges(diagram, drag("line", 1, { x: 100, y: 500 })));
  assert.deepEqual([d.line.x, d.line.y, d.line.points], [0, 400, [[0, 0], [100, 100], [200, 0]]], "dragging a line's middle point moves just that point");
  assert.equal(Object.keys(d).length, 1, "and changes nothing else");
  const start = byId(pointChanges(diagram, drag("line", 0, { x: 300, y: 230 })));
  assert.deepEqual([ends(start.line)[0], start.line.startBinding], [[300, 230], undefined], "a line's end goes where it is let go, over a shape too: lines bind to nothing");
}
{
  const d = byId(pointChanges(diagram, drag("ab", 1, { x: 350, y: 230 })));
  const cut = edgePoint(c, { x: 106, y: 30 });
  assert.deepEqual(ends(d.ab), [[106, 30], [cut.x, cut.y]], "an arrow's end let go over a shape is cut back to its outline, 6 past it, toward the next point");
  assert.equal(d.ab.endBinding.elementId, "c", "and binds to that shape");
  assert.deepEqual(d.c.boundElements, [{ id: "ab", type: "arrow" }], "which lists the arrow");
  assert.deepEqual(d.b.boundElements, [], "the shape it left no longer lists it");
  assert.deepEqual(d.ab.startBinding, ab.startBinding, "the other end stays bound");
  const mid = { x: (106 + cut.x) / 2, y: (30 + cut.y) / 2 };
  assert.deepEqual([d["ab-label"].x + d["ab-label"].width / 2, d["ab-label"].y + d["ab-label"].height / 2], [mid.x, mid.y], "the label is centred on the moved arrow");
}
{
  const d = byId(pointChanges(diagram, drag("ab", 1, { x: 250, y: 120 })));
  assert.deepEqual([ends(d.ab)[1], d.ab.endBinding], [[250, 120], null], "let go on empty canvas the end stays there and lets go of its shape");
  assert.deepEqual(d.b.boundElements, [], "which no longer lists the arrow");
  const same = byId(pointChanges(diagram, drag("ab", 1, { x: 50, y: 30 })));
  assert.equal(same.ab.endBinding, null, "a two-point arrow cannot have both ends on one shape");
  assert.equal(same.a, undefined, "so the shape its start is on is left as it is");
}
console.log("points ok");
