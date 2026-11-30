import assert from "node:assert/strict";
import { moveElements, deleteElements, styleChanges, dragChanges, isDrag, newDrag, dragTo } from "../edit.js";
import { DEFAULT_STYLE } from "../build.js";

// The house style in one stroke colour.
const ink = (strokeColor) => ({ ...DEFAULT_STYLE, strokeColor });

// A made-up diagram: box "a" (labelled) -> box "b" by a labelled arrow, plus a free note.
function diagram() {
  const a = { id: "a", type: "rectangle", x: 0, y: 0, width: 100, height: 60, version: 3, custom: "kept", boundElements: [{ type: "text", id: "a-label" }, { id: "ab", type: "arrow" }] };
  const aLabel = { id: "a-label", type: "text", x: 28, y: 17.5, width: 44, height: 25, text: "Ask", fontSize: 20, lineHeight: 1.25, containerId: "a" };
  const b = { id: "b", type: "rectangle", x: 300, y: 0, width: 100, height: 60, boundElements: [{ id: "ab", type: "arrow" }] };
  const ab = {
    id: "ab", type: "arrow", x: 106, y: 30, width: 188, height: 0, points: [[0, 0], [188, 0]], elbowed: false,
    startBinding: { elementId: "a", mode: "orbit", fixedPoint: [1.06, 0.5] }, endBinding: { elementId: "b", mode: "orbit", fixedPoint: [-0.06, 0.5] },
    boundElements: [{ type: "text", id: "ab-label" }],
  };
  const abLabel = { id: "ab-label", type: "text", x: 189, y: 17.5, width: 22, height: 25, text: "go", fontSize: 20, lineHeight: 1.25, containerId: "ab" };
  const note = { id: "note", type: "text", x: 0, y: 200, width: 55, height: 25, text: "hello", fontSize: 20, lineHeight: 1.25, textAlign: "left", containerId: null };
  return [a, aLabel, b, ab, abLabel, note];
}
const byId = (changes) => Object.fromEntries(changes.map((el) => [el.id, el]));

{
  const c = byId(moveElements(diagram(), ["b"], 50, 100));
  assert.deepEqual([c.b.x, c.b.y], [350, 100], "a moved shape moves by the drag");
  assert.deepEqual([c.ab.x, c.ab.y, c.ab.points], [106, 30, [[0, 0], [238, 100]]], "an arrow bound to a moved shape keeps its other end and moves its bound end with the shape");
  assert.deepEqual(c.ab.endBinding, diagram()[3].endBinding, "the binding stays, since its fixedPoint is relative to the shape");
  assert.deepEqual([c["ab-label"].x + 11, c["ab-label"].y + 12.5], [106 + 119, 30 + 50], "the arrow's label recentres on the moved arrow");
  assert.equal(c.a, undefined, "the shape at the other end is not touched");
}
{
  const c = byId(moveElements(diagram(), ["a"], 10, 0));
  assert.deepEqual([c["a-label"].x, c.a.custom, c.a.version, c.a.boundElements.length], [38, "kept", 3, 2], "a moved box takes its label and keeps its other fields and version for the merge");
  assert.deepEqual([c.ab.x, c.ab.points[1]], [116, [178, 0]], "the arrow's start follows the box");
}
{
  const c = byId(moveElements(diagram(), ["ab"], 0, 50));
  assert.deepEqual([c.ab.y, c.ab.startBinding, c.ab.endBinding, c["ab-label"].y], [80, null, null, 67.5], "an arrow dragged by itself moves with its label and lets go of its shapes");
  assert.deepEqual([c.a.boundElements, c.b.boundElements], [[{ type: "text", id: "a-label" }], []], "the shapes it let go of no longer list it");
}
{
  const c = byId(deleteElements(diagram(), ["a"]));
  assert.deepEqual([c.a.isDeleted, c["a-label"].isDeleted], [true, true], "deleting a box deletes it and its label");
  assert.deepEqual([c.ab.startBinding, c.ab.endBinding.elementId, c.ab.isDeleted], [null, "b", undefined], "an arrow bound to it lets go of it and stays");
}
{
  const c = byId(deleteElements(diagram(), ["ab"]));
  assert.deepEqual([c.ab.isDeleted, c["ab-label"].isDeleted], [true, true], "deleting an arrow deletes it and its label");
  assert.deepEqual([c.a.boundElements, c.b.boundElements], [[{ type: "text", id: "a-label" }], []], "the shapes it was bound to no longer list it");
}
{
  const c = byId(moveElements(diagram(), ["a", "b"], 20, 10));
  assert.deepEqual([c.a.x, c.a.y, c.b.x, c.b.y, c["a-label"].x, c["a-label"].y], [20, 10, 320, 10, 48, 27.5], "several selected shapes move together, with their labels");
  assert.deepEqual([c.ab.x, c.ab.y, c.ab.points, c.ab.startBinding, c.ab.endBinding], [126, 40, [[0, 0], [188, 0]], diagram()[3].startBinding, diagram()[3].endBinding],
    "an arrow between two moved shapes moves whole and stays bound");
  assert.deepEqual([c["ab-label"].x, c["ab-label"].y], [209, 27.5], "and its label goes with it");
}
{
  const c = byId(moveElements(diagram(), ["a", "ab"], 0, 50));
  assert.deepEqual([c.ab.y, c.ab.points, c.ab.startBinding, c.ab.endBinding], [80, [[0, 0], [188, 0]], diagram()[3].startBinding, null],
    "a selected arrow moves with the selection once, keeps its moved shape and lets go of the one left behind");
  assert.deepEqual([c.b.boundElements, c.a.boundElements.length, c["ab-label"].y], [[], 2, 67.5], "only the shape left behind stops listing it, and its label moves too");
}
{
  const elbow = diagram().map((el) => (el.id === "ab" ? { ...el, elbowed: true } : el));
  const c = byId(moveElements(elbow, ["a", "ab"], 0, 50));
  assert.deepEqual([c.ab.x, c.ab.y, c.ab.points.length, c.ab.endBinding.elementId], [106, 80, 4, "b"], "a selected elbow arrow bound at both ends follows its one moved shape with a bend, as in Excalidraw, and stays bound");
}
{
  const both = byId(deleteElements(diagram(), ["a", "ab"]));
  assert.deepEqual(["a", "a-label", "ab", "ab-label"].map((id) => both[id].isDeleted), [true, true, true, true], "deleting several deletes each with its label");
  assert.deepEqual([both.b.boundElements, both.note], [[], undefined], "and clears the bindings they leave, touching nothing else");
  const reversed = byId(deleteElements(diagram(), ["ab", "a"]));
  assert.deepEqual([Object.keys(reversed).sort(), reversed.b], [Object.keys(both).sort(), both.b], "in either order");
}
{
  const c = byId(styleChanges(diagram(), "a", { strokeColor: "#e03131" }));
  assert.deepEqual([c.a.strokeColor, c["a-label"].strokeColor, Object.keys(c).length], ["#e03131", "#e03131", 2], "a stroke colour applies to the selected element and its label");
  const faded = byId(styleChanges(diagram(), "a", { opacity: 30 }));
  assert.deepEqual([faded.a.opacity, faded["a-label"].opacity, faded["a-label"].strokeColor], [30, 30, undefined], "opacity reaches the label too, without giving it a colour");
  const wide = styleChanges(diagram(), "a", { strokeWidth: 4 });
  assert.deepEqual([wide.length, wide[0].strokeWidth, wide[0].custom, wide[0].version], [1, 4, "kept", 3], "a stroke width changes only the box and keeps its other fields and version for the merge");
  const [filled] = styleChanges(diagram(), "b", { backgroundColor: "#a5d8ff" });
  assert.deepEqual([filled.backgroundColor, filled.fillStyle], ["#a5d8ff", "solid"], "a background is filled solid, as the pane draws it");
  const [dashed] = styleChanges(diagram(), "ab", { strokeStyle: "dashed" });
  assert.equal(dashed.strokeStyle, "dashed", "an arrow takes a stroke style");
}
{
  const [sharp] = styleChanges(diagram(), "a", { edges: "sharp" });
  const [round] = styleChanges([{ ...sharp, roundness: null }], "a", { edges: "round" });
  assert.deepEqual([sharp.roundness, round.roundness], [null, { type: 3 }], "a rectangle's edges go sharp and back to Excalidraw's adaptive roundness");
  const diamond = { id: "d", type: "diamond", x: 0, y: 0, width: 10, height: 10, roundness: null };
  const line = { id: "l", type: "line", x: 0, y: 0, points: [[0, 0], [10, 0]], roundness: null };
  const ellipse = { id: "e", type: "ellipse", x: 0, y: 0, width: 10, height: 10, roundness: null };
  assert.deepEqual(styleChanges([diamond], "d", { edges: "round" })[0].roundness, { type: 2 }, "a round diamond gets proportional roundness");
  assert.deepEqual(styleChanges([line], "l", { edges: "round" })[0].roundness, { type: 2 }, "a round line gets proportional roundness");
  assert.equal(styleChanges([ellipse], "e", { edges: "round" })[0].roundness, null, "an ellipse has no edges to change");
  assert.deepEqual(styleChanges(diagram(), "missing", { strokeWidth: 1 }), [], "a style change on a missing element changes nothing");
}
{
  const start = { x: 350, y: 30 }, at = { x: 380, y: 70 };
  assert.equal(dragChanges(diagram(), { kind: "move", ids: ["b"], start, at })[0].x, 330, "a move drag moves the element by the drag, and lists it first");
  const [box] = dragChanges(diagram(), { kind: "rectangle", start: at, at: start }, ink("#2f9e44"));
  assert.deepEqual([box.type, box.x, box.y, box.width, box.height, box.strokeColor], ["rectangle", 350, 30, 30, 40, "#2f9e44"], "a box drag makes a box between its corners in the picked colour");
  const [arrow, a, b] = dragChanges(diagram(), { kind: "arrow", start: { x: 50, y: 30 }, at: { x: 350, y: 30 } }, ink("#1e1e1e"));
  assert.deepEqual([arrow.type, a.id, b.id], ["arrow", "a", "b"], "an arrow drag makes an arrow first, then the shapes it binds");
  const [diamond] = dragChanges(diagram(), { kind: "diamond", start: at, at: start }, ink("#1e1e1e"));
  const [ellipse] = dragChanges(diagram(), { kind: "ellipse", start, at }, ink("#1e1e1e"));
  assert.deepEqual([diamond.type, diamond.x, diamond.width, ellipse.type, ellipse.y, ellipse.height], ["diamond", 350, 30, "ellipse", 30, 40], "a diamond or ellipse drag makes one in the box between its corners");
  const line = dragChanges(diagram(), { kind: "line", start: { x: 50, y: 30 }, at: { x: 350, y: 30 } }, ink("#1e1e1e"));
  assert.deepEqual([line.length, line[0].type, line[0].startBinding, line[0].endBinding], [1, "line", null, null], "a line drag between two shapes makes only a line, bound to neither");
}
{
  const drag = (kind, dx, dy) => ({ kind, start: { x: 0, y: 0 }, at: { x: dx, y: dy } });
  assert.equal(isDrag(drag("move", 2, 2), 1), false, "a press that barely moves is a click, not a move");
  assert.equal(isDrag(drag("arrow", 4, 0), 1), true, "a press that moves 4 screen px is a drag");
  assert.equal(isDrag(drag("arrow", 4, 0), 0.5), false, "the distance is in screen px, so zoomed out it takes more scene units");
  assert.equal(isDrag(drag("rectangle", 100, 1), 1), false, "a box drag that is wide but flat draws no sliver");
  assert.equal(isDrag(drag("diamond", 100, 1), 1) || isDrag(drag("ellipse", 1, 100), 1), false, "nor does a flat diamond or ellipse drag");
  assert.equal(isDrag(drag("line", 4, 0), 1), true, "a line needs only one direction, like an arrow");
}
{
  const pen = (moves, zoom = 1) => moves.reduce((d, [x, y]) => dragTo(d, { x, y }, zoom), newDrag("freedraw", [], { x: 0, y: 0 }));
  assert.deepEqual(pen([[0.5, 0], [1, 0], [1.4, 0], [2.2, 0]]).points, [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2.2, y: 0 }], "a pen keeps a pointer position only once it is a screen px from the last one kept");
  assert.equal(pen([[0.5, 0], [1, 0]], 2).points.length, 3, "zoomed in, half a scene unit is a whole screen px, so it is kept");
  assert.deepEqual(pen([[3, 4]]).at, { x: 3, y: 4 }, "the drag follows the pointer");
  assert.equal(dragTo(newDrag("arrow", [], { x: 0, y: 0 }), { x: 9, y: 9 }, 1).points.length, 1, "only the pen keeps the points it passes");
  assert.equal(isDrag(pen([[1, 1], [2, 1], [1, 0]]), 1), false, "a pen press that wobbles under 4 screen px is a click and draws nothing");
  assert.equal(isDrag(pen([[3, 3], [6, 0], [1, 0]]), 1), true, "a pen stroke that went 4 px out and came back to its start still counts");
  const stroke = dragChanges([], pen([[5, 5], [10, 0]]), ink("#e03131"));
  assert.deepEqual([stroke.length, stroke[0].type, stroke[0].strokeColor], [1, "freedraw", "#e03131"], "releasing the pen writes one freedraw in the current colour");
  const [moved] = moveElements(stroke, [stroke[0].id], 7, -3);
  assert.deepEqual([moved.x, moved.y, moved.points], [7, -3, stroke[0].points], "moving a pen stroke shifts it and keeps its points");
  assert.equal(deleteElements(stroke, [stroke[0].id])[0].isDeleted, true, "a pen stroke can be deleted");
}
console.log("edit ok");
