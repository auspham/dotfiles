import assert from "node:assert/strict";
import { conversionKind, nextType, remember, switchChanges, linearType } from "../convert.js";
import { elbowPoints, fixedSegmentsOf } from "../elbow.js";
import { setLabel } from "../editing.js";
import { newRectangle, newDiamond, newArrow, newLine, DEFAULT_STYLE } from "../build.js";
import { binding, edgePoint } from "../arrows.js";
import { applyChanges } from "../scene.js";

const style = DEFAULT_STYLE;
const byId = (changes) => Object.fromEntries(changes.map((el) => [el.id, el]));
const scene = (raw) => applyChanges({ raw: [], elements: [], background: "#ffffff" }, raw);
const open = (elements, ids) => remember({ kind: conversionKind(elements, ids), fontSizes: {}, linear: {} }, elements, ids);
// Switches as the row does: the changes written, then remembered as they now are.
function switchTo(s, ids, memory, type) {
  const next = applyChanges(s, switchChanges(s.raw, ids, memory, type));
  return { s: next, memory: remember(memory, next.raw, ids) };
}

{
  const box = { ...newRectangle({ x: 0, y: 0, width: 100, height: 60 }, style), id: "box" };
  const diamond = { ...newDiamond({ x: 200, y: 0, width: 100, height: 60 }, style), id: "dia" };
  const arrow = { ...newArrow({ x: 0, y: 200 }, { x: 100, y: 200 }, style), id: "free" };
  const els = [box, diamond, arrow];
  assert.equal(conversionKind(els, ["box", "free"]), "shape", "a selection with any rectangle, diamond or ellipse switches shapes");
  assert.equal(conversionKind(els, ["free"]), "linear", "a free arrow switches among lines and arrows");
  assert.equal(conversionKind(els, []), null, "nothing selected has nothing to switch");
  assert.deepEqual([nextType(els, ["box"], "shape", "right"), nextType(els, ["dia"], "shape", "right"), nextType(els, ["dia"], "shape", "left")], ["diamond", "ellipse", "rectangle"], "Tab steps rectangle, diamond, ellipse; Shift+Tab steps back");
  assert.equal(nextType([{ ...diamond, type: "ellipse" }], ["dia"], "shape", "right"), "rectangle", "Tab after an ellipse comes round to a rectangle");
  assert.deepEqual([nextType(els, ["box", "dia"], "shape", "right"), nextType(els, ["box", "dia"], "shape", "left")], ["rectangle", "diamond"], "mixed shapes go to the first type on Tab and the second on Shift+Tab");
  assert.deepEqual([nextType(els, ["free"], "linear", "right"), nextType(els, ["free"], "linear", "left")], ["curvedArrow", "line"], "a sharp arrow steps to curved on Tab and to line on Shift+Tab");
}
{
  const box = { ...newRectangle({ x: 10, y: 20, width: 160, height: 60 }, { ...style, strokeColor: "#e03131", backgroundColor: "#a5d8ff" }), id: "box" };
  const [switched] = switchChanges([box], ["box"], open([box], ["box"]), "ellipse");
  const { type, roundness, ...kept } = switched;
  const { type: _t, roundness: _r, ...was } = box;
  assert.deepEqual([type, kept], ["ellipse", was], "a switched shape keeps its id, box, style and every other field");
  assert.deepEqual([roundness, switchChanges([switched], ["box"], open([switched], ["box"]), "rectangle")[0].roundness], [{ type: 2 }, { type: 3 }], "round edges stay round, written as the new type writes them");
  const sharp = { ...box, roundness: null };
  assert.equal(switchChanges([sharp], ["box"], open([sharp], ["box"]), "diamond")[0].roundness, null, "sharp edges stay sharp");
}
{
  const box = { ...newRectangle({ x: 0, y: 0, width: 160, height: 60 }, style), id: "box" };
  let s = scene([box]);
  s = applyChanges(s, setLabel(s.raw, s.raw[0], "Ask the coordinator", style));
  let memory = open(s.raw, ["box"]);
  const label = () => s.raw.find((el) => el.containerId === "box");
  const first = label();
  ({ s, memory } = switchTo(s, ["box"], memory, "diamond"));
  const shape = () => s.raw.find((el) => el.id === "box");
  assert.deepEqual([shape().type, shape().width, shape().height], ["diamond", 160, 60], "a labelled shape keeps its size when it switches");
  assert.ok(label().fontSize < 20, "its label shrinks to fit the smaller room of a diamond");
  assert.ok(label().width <= 160 / 2 - 10 && label().height <= 60 / 2 - 10, "and fits inside the diamond's room");
  assert.deepEqual(shape().boundElements, [{ type: "text", id: label().id }], "the label stays bound to it");
  ({ s, memory } = switchTo(s, ["box"], memory, "ellipse"));
  ({ s, memory } = switchTo(s, ["box"], memory, "rectangle"));
  assert.deepEqual([shape().type, label().fontSize, label().text, label().x, label().y], ["rectangle", 20, first.text, first.x, first.y], "a round trip back to the rectangle brings the label's first font size back");
}
{
  // Two made-up boxes joined by an arrow bound near a corner of the first and to the middle of the second's left side.
  const listing = { boundElements: [{ id: "ab", type: "arrow" }] };
  const a = { ...newRectangle({ x: 0, y: 0, width: 100, height: 100 }, style), ...listing, id: "a" };
  const b = { ...newRectangle({ x: 300, y: 0, width: 100, height: 100 }, style), ...listing, id: "b" };
  const from = { x: 104, y: 104 }, to = { x: 294, y: 50 };
  const ab = { ...newArrow(from, to, style), id: "ab", startBinding: binding(a, from), endBinding: binding(b, to) };
  const els = [a, b, ab];
  const c = byId(switchChanges(els, ["a", "b"], open(els, ["a", "b"]), "ellipse"));
  const start = [c.ab.x, c.ab.y], end = [c.ab.x + c.ab.points[1][0], c.ab.y + c.ab.points[1][1]];
  assert.deepEqual(end, [294, 50], "an arrow end already on the new outline stays where it is");
  assert.ok(Math.abs(Math.hypot(start[0] - 50, start[1] - 50) - 56) < 0.01 && start[0] === start[1], "an end off the new outline moves onto it, the binding gap out, toward where it was");
  assert.deepEqual([c.ab.startBinding.elementId, c.ab.endBinding, c.ab.startBinding.fixedPoint.map((v) => Math.round(v * 100) / 100)], ["a", ab.endBinding, [0.9, 0.9]], "both ends stay bound when both its shapes switch, and the moved end's binding follows it");
}
{
  // A made-up box with an arrow bound at its corner, stepped through every shape and back.
  const box = { ...newRectangle({ x: 0, y: 0, width: 100, height: 100 }, style), boundElements: [{ id: "tie", type: "arrow" }], id: "box" };
  const from = { x: 106, y: 106 };
  let s = scene([box, { ...newArrow(from, { x: 300, y: 300 }, style), id: "tie", startBinding: binding(box, from), endBinding: null }]);
  let memory = open(s.raw, ["box"]);
  for (const type of ["diamond", "ellipse", "rectangle"]) {
    ({ s, memory } = switchTo(s, ["box"], memory, type));
    const shape = s.raw.find((el) => el.id === "box"), tie = s.raw.find((el) => el.id === "tie");
    const start = { x: tie.x, y: tie.y }, onOutline = edgePoint(shape, start);
    assert.ok(Math.hypot(onOutline.x - start.x, onOutline.y - start.y) < 0.01, `a bound arrow end sits the binding gap out from the ${type}'s outline`);
  }
  const tie = s.raw.find((el) => el.id === "tie");
  assert.ok(tie.x > 100 && tie.y > 100, "and back on the rectangle it is outside the box again, not left inside it");
}
{
  const sharp = { ...newArrow({ x: 0, y: 0 }, { x: 100, y: 60 }, style), id: "s" };
  let s = scene([sharp]);
  let memory = open(s.raw, ["s"]);
  for (const type of ["curvedArrow", "elbowArrow", "line"]) ({ s, memory } = switchTo(s, ["s"], memory, type));
  assert.deepEqual([s.raw[0].type, s.raw[0].points], ["line", sharp.points], "an arrow taken through elbow to a line gets back the points it had before the elbow");
}
{
  const line = { ...newLine({ x: 0, y: 0 }, { x: 100, y: 60 }, style), id: "l", version: 4, versionNonce: 7 };
  let s = scene([line]);
  let memory = open(s.raw, ["l"]);
  ({ s, memory } = switchTo(s, ["l"], memory, "sharpArrow"));
  const now = () => s.raw[0];
  assert.deepEqual([now().type, now().elbowed, now().roundness, now().endArrowhead, now().points], ["arrow", false, null, "triangle", line.points], "a line switched to a sharp arrow keeps its points and gets the pane's arrowhead");
  ({ s, memory } = switchTo(s, ["l"], memory, "curvedArrow"));
  assert.deepEqual([linearType(now()), now().roundness], ["curvedArrow", { type: 2 }], "a curved arrow is an arrow with round edges");
  ({ s, memory } = switchTo(s, ["l"], memory, "elbowArrow"));
  assert.deepEqual([linearType(now()), now().points, now().endArrowhead], ["elbowArrow", [[0, 0], [0, 60], [100, 60]], "arrow"], "an elbow arrow gets right-angled points");
  ({ s, memory } = switchTo(s, ["l"], memory, "line"));
  const { version, versionNonce, ...back } = now();
  const { version: _v, versionNonce: _n, ...first } = line;
  assert.deepEqual(back, first, "switching back to a line restores it as it was");
  assert.deepEqual([version, versionNonce], [s.raw[0].version, s.raw[0].versionNonce], "carrying the current version, so the write is not taken for an older copy");
}
{
  const a = { id: "a", type: "rectangle", x: 0, y: 0, width: 100, height: 100 };
  const bound = { id: "bound", type: "arrow", x: 0, y: 0, points: [[0, 0], [50, 0]], startBinding: { elementId: "a" }, endBinding: null };
  assert.equal(conversionKind([a, bound], ["bound"]), null, "an arrow bound to a shape is not switched");
}
{
  assert.deepEqual(elbowPoints([[0, 0], [100, 10]]), [[0, 0], [100, 0]], "a nearly flat line becomes one straight segment");
  const zigzag = [[0, 0], [100, 0], [100, 100], [200, 100], [200, 200]];
  assert.deepEqual(fixedSegmentsOf(elbowPoints(zigzag)).map((seg) => seg.index), [2, 3], "an elbow arrow's inner segments are fixed, not its first and last");
}
console.log("convert ok");
