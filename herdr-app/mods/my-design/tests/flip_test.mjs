import assert from "node:assert/strict";
import { flipChanges } from "../flip.js";

const byId = (changes) => Object.fromEntries(changes.map((el) => [el.id, el]));

// A made-up board: a rectangle "src" with a left-aligned label, and a free text "t".
const src = { id: "src", type: "rectangle", x: 0, y: 0, width: 100, height: 60, strokeColor: "#e03131", backgroundColor: "#ffc9c9", fillStyle: "solid", strokeWidth: 4, strokeStyle: "dashed", opacity: 60, roughness: 0, roundness: { type: 3 }, boundElements: [{ type: "text", id: "src-label" }] };
const srcLabel = { id: "src-label", type: "text", x: 20, y: 5, width: 60, height: 50, text: "Big", originalText: "Big", fontSize: 40, fontFamily: 5, textAlign: "left", lineHeight: 1.25, strokeColor: "#2f9e44", containerId: "src" };
const free = { id: "t", type: "text", x: 0, y: 200, width: 55, height: 25, text: "hello", originalText: "hello", fontSize: 20, fontFamily: 8, textAlign: "left", lineHeight: 1.25 };

{
  const arrow = { id: "ar", type: "arrow", x: 0, y: 0, width: 100, height: 50, points: [[0, 0], [100, 50]], startArrowhead: null, endArrowhead: "arrow" };
  const h = byId(flipChanges([src, srcLabel, arrow], ["src", "ar"], "horizontal"));
  assert.deepEqual([h.src.x, h.src.y, h.src.width], [0, 0, 100], "a flip keeps the box where it is when it fills the selection");
  assert.deepEqual([h.ar.x + h.ar.points[1][0], h.ar.y + h.ar.points[1][1], h.ar.x + h.ar.points[0][0]], [0, 50, 100], "an arrow is mirrored across the middle: its end now on the left");
  assert.equal(h["src-label"].x, 5, "the left-aligned label stays at the left of its box: text is never mirrored");
  const v = byId(flipChanges([src, { ...free, x: 0, y: 100, width: 50 }], ["src", "t"], "vertical"));
  assert.deepEqual([v.src.y, v.t.y], [65, 0], "a vertical flip swaps elements top for bottom across the middle of the selection");
  const bound = { ...arrow, startBinding: { elementId: "src" }, endBinding: null };
  const swap = flipChanges([src, bound], ["ar"], "horizontal")[0];
  assert.deepEqual([swap.startArrowhead, swap.endArrowhead, swap.points], ["arrow", null, bound.points], "a bound arrow alone only swaps its arrowheads, as in Excalidraw");
  const turned = byId(flipChanges([{ ...src, angle: 0.5 }], ["src"], "horizontal")).src;
  assert.ok(Math.abs(turned.angle - (2 * Math.PI - 0.5)) < 1e-9, "a turned box turns the other way");
}
{
  const flat = { id: "flat", type: "arrow", x: 0, y: 0, width: 100, height: 0, points: [[0, 0], [100, 0]], startArrowhead: null, endArrowhead: "arrow" };
  const [f] = flipChanges([flat], ["flat"], "horizontal");
  assert.deepEqual([f.x, f.points], [100, [[0, 0], [-100, 0]]], "a flat arrow alone flips to point the other way, its head kept on its end");
  const a = { id: "a", type: "rectangle", x: 0, y: 0, width: 100, height: 60, boundElements: [{ type: "arrow", id: "ab" }] };
  const b = { id: "b", type: "rectangle", x: 200, y: 0, width: 100, height: 60, boundElements: [{ type: "arrow", id: "ab" }] };
  const ab = { id: "ab", type: "arrow", x: 100, y: 30, width: 100, height: 0, points: [[0, 0], [100, 0]], startBinding: { elementId: "a", fixedPoint: [1, 0.5] }, endBinding: { elementId: "b", fixedPoint: [0, 0.5] } };
  const all = byId(flipChanges([a, b, ab], ["a", "b", "ab"], "horizontal"));
  assert.deepEqual([all.a.x, all.b.x], [200, 0], "the boxes swap sides");
  assert.deepEqual([all.ab.startBinding.elementId, all.ab.startBinding.fixedPoint, all.ab.endBinding.fixedPoint], ["a", [0, 0.5], [1, 0.5]], "the arrow stays bound to both, each end on the mirrored side of its box");
  const left = byId(flipChanges([a, b, ab], ["a", "ab"], "horizontal"));
  assert.deepEqual([left.ab.endBinding, left.b.boundElements], [null, []], "an arrow flipped away from a box left behind lets go of it");
  const t = { id: "t", type: "text", x: 0, y: 200, width: 50, height: 25 };
  const follows = byId(flipChanges([a, b, ab, t], ["a", "t"], "vertical"));
  assert.deepEqual([follows.a.y, follows.ab.y + follows.ab.points[0][1]], [165, 195], "an arrow left out that is bound to a flipped box follows it down");
}
console.log("flip ok");
