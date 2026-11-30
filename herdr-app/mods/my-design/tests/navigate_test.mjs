import assert from "node:assert/strict";
import { nodeInDirection } from "../navigate.js";

const box = (id, x, y, width = 120, height = 60) => ({ id, type: "rectangle", x, y, width, height });
const link = (from, to) => ({ id: `${from}-${to}`, type: "arrow", x: 0, y: 0, points: [[0, 0], [1, 1]], startBinding: { elementId: from }, endBinding: { elementId: to } });

// A made-up flowchart: "start" links to one node each way, and "lone" is not linked.
const start = box("start", 0, 0);
const chart = [start, box("right", 220, -100), box("below", 0, 200, 80), box("left", -300, 10, 100, 40), box("above", 0, -200), box("lone", 600, 0),
  link("start", "right"), link("start", "below"), link("left", "start"), link("start", "above")];
for (const [direction, id] of [["right", "right"], ["down", "below"], ["left", "left"], ["up", "above"]]) {
  assert.equal(nodeInDirection(chart, start, direction), id, `Alt+${direction} moves to the linked node that way`);
}
{
  const elements = [start, box("ahead", 400, 0), box("aside", 200, 250), link("start", "ahead"), link("start", "aside")];
  assert.equal(nodeInDirection(elements, start, "right"), "ahead", "a node straight ahead wins over a nearer one far off to the side");
}
{
  const elements = [start, box("beside", 0, 100), link("start", "beside")];
  assert.equal(nodeInDirection(elements, start, "right"), null, "a node whose centre is not past the edge that way is not a target");
  assert.equal(nodeInDirection([start, box("lone", 300, 0)], start, "right"), null, "a node not linked to the flowchart is not a target");
}
{
  const elements = [start, box("pointed", 220, -80), box("pointing", 220, 80), link("start", "pointed"), link("pointing", "start")];
  assert.equal(nodeInDirection(elements, start, "right"), "pointed", "on a near tie a node the current one links to wins over one linking to it");
  const both = [start, box("top", 220, -80), box("bottom", 220, 80), link("start", "top"), link("start", "bottom")];
  assert.equal(nodeInDirection(both, start, "right"), "top", "a full tie goes to the upper one, in reading order");
}
assert.equal(nodeInDirection(chart, chart[6], "right"), null, "an arrow is not a flowchart node to move from");
console.log("navigate ok");
