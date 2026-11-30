import assert from "node:assert/strict";
import { newNodes, placeCluster, linkArrow, connectedNodes, directionOf } from "../flowchart.js";

// A made-up start node, styled unlike the house style so the copy shows.
const start = {
  id: "start", type: "rectangle", x: 0, y: 0, width: 120, height: 60, strokeColor: "#e03131", backgroundColor: "#a5d8ff", fillStyle: "solid",
  strokeWidth: 4, strokeStyle: "dashed", roughness: 0, opacity: 80, roundness: { type: 3 }, boundElements: [{ id: "label", type: "text" }], version: 5, versionNonce: 9,
};
const linkTo = (id, from, to) => ({ id, type: "arrow", x: 0, y: 0, points: [[0, 0], [1, 1]], startBinding: { elementId: from, fixedPoint: [1, 0.5] }, endBinding: { elementId: to, fixedPoint: [0, 0.5] } });
const box = (id, x, y, width = 120, height = 60) => ({ id, type: "rectangle", x, y, width, height });
const add = (elements, direction, count) => newNodes(elements, elements[0], { direction, count, crossStart: null });
const nodesOf = (result) => result.changes.slice(1).filter((el) => el.type !== "arrow");
const arrowsOf = (result) => result.changes.filter((el) => el.type === "arrow");
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is ${b}`);

// What Excalidraw's own createNodes gives for this start node, read from @excalidraw/element 0.18.0-dabd83c.
const ONE = { right: [220, 0], left: [-220, 0], down: [0, 160], up: [0, -160] };
for (const [direction, [x, y]] of Object.entries(ONE)) {
  const [node] = nodesOf(add([start], direction, 1));
  assert.deepEqual([node.x, node.y, node.width, node.height], [x, y, 120, 60], `one new node goes one gap of 100 to the ${direction}, the start node's size`);
}
{
  const ys = nodesOf(add([start], "right", 3)).map((n) => n.y);
  assert.deepEqual(ys, [-160, 0, 160], "three to the right stack a gap apart, centred on the start node");
  const xs = nodesOf(add([start], "down", 2)).map((n) => n.x);
  assert.deepEqual(xs, [-110, 110], "two below sit side by side, centred under it");
}
{
  const [node] = nodesOf(add([start], "right", 1));
  const style = ["type", "strokeColor", "backgroundColor", "fillStyle", "strokeWidth", "strokeStyle", "roughness", "opacity", "roundness"];
  assert.deepEqual(style.map((k) => node[k]), style.map((k) => start[k]), "a new node copies the start node's type and style");
  assert.notEqual(node.id, start.id, "a new node gets its own id");
  for (const type of ["diamond", "ellipse"]) assert.equal(nodesOf(add([{ ...start, type }], "up", 1))[0].type, type, `a ${type} grows ${type}s`);
}
{
  const result = add([start], "right", 1);
  const [arrow] = arrowsOf(result);
  const [node] = nodesOf(result);
  assert.deepEqual([arrow.x, arrow.points, arrow.elbowed], [126, [[0, 0], [88, 0]], true], "the link is an elbow arrow from 6 past the start node's side to 6 short of the new node's");
  near(arrow.y, 30.006);
  assert.deepEqual([arrow.startBinding.elementId, arrow.endBinding.elementId, arrow.startBinding.mode], ["start", node.id, "orbit"], "the link is bound to the start node and the new node");
  near(arrow.startBinding.fixedPoint[0], 1.05);
  near(arrow.endBinding.fixedPoint[0], -0.05);
  assert.deepEqual([arrow.strokeColor, arrow.strokeStyle, arrow.strokeWidth, arrow.opacity, arrow.endArrowhead, arrow.startArrowhead], ["#e03131", "dashed", 4, 80, "triangle", null], "the link takes the start node's stroke and a triangle head");
  assert.deepEqual(node.boundElements, [{ id: arrow.id, type: "arrow" }], "the new node lists its link");
  assert.deepEqual(result.changes[0].boundElements, [{ id: "label", type: "text" }, { id: arrow.id, type: "arrow" }], "the start node keeps its label and lists the link");
  assert.equal(result.changes[0].version, 5, "the start node keeps its version for the merge");
  assert.equal(result.first, node.id, "the new node is the one to select");
}
{
  const result = add([start], "down", 3);
  const arrows = arrowsOf(result);
  assert.deepEqual(arrows.map((a) => a.points.map(([x, y]) => [Math.round(x), Math.round(y)])), [[[0, 0], [0, 44], [-220, 44], [-220, 88]], [[0, 0], [0, 88]], [[0, 0], [0, 44], [220, 44], [220, 88]]], "links to nodes off to the side bend halfway across the gap, as Excalidraw routes them");
  assert.equal(result.changes[0].boundElements.filter((b) => b.type === "arrow").length, 3, "the start node lists every link once");
  assert.equal(result.first, nodesOf(result)[0].id, "the first node of the cluster is the one to select, as Excalidraw selects it");
}
{
  const elements = [start, box("child", 220, 0), linkTo("s-c", "start", "child")];
  assert.deepEqual(nodesOf(add(elements, "right", 1)).map((n) => n.y), [160], "a linked node already in the way pushes the new one to the nearest free place");
  const two = newNodes(elements, start, { direction: "right", count: 2, crossStart: 160 });
  assert.deepEqual(nodesOf(two).map((n) => n.y), [160, 320], "a pushed cluster grows without moving the nodes it showed");
  assert.deepEqual(nodesOf(add([start, box("far", 220, 0)], "right", 1)).map((n) => n.y), [0], "a node not linked to the flowchart is not in the way");
}
{
  const { positions } = placeCluster(start, { direction: "up", count: 2, crossStart: null }, [[-30, -200, 150, -120]]);
  assert.deepEqual(positions, [{ x: 250, y: -160 }, { x: 470, y: -160 }], "going up, an obstacle above moves the cluster aside along the row, to the right on a tie, as Excalidraw does");
}
{
  const elements = [start, box("b", 300, 0), box("c", 600, 0), box("lone", 0, 400), linkTo("ab", "start", "b"), linkTo("bc", "b", "c")];
  assert.deepEqual(connectedNodes(elements, start).map((n) => n.id), ["b", "c"], "the flowchart is every node reached through links bound at both ends");
}
assert.deepEqual(["up", "down", "left", "right", "a"].map(directionOf), ["up", "down", "left", "right", null], "only the arrow keys have a direction");
{
  const arrow = linkArrow(start, box("n", 0, 160), "down");
  assert.deepEqual(arrow.points.length, 2, "a node straight ahead gets a straight link");
}
console.log("flowchart ok");
