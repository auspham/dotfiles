import assert from "node:assert/strict";
import { arrowKeyAction, nudgeChanges, nextFlowchart, arrowKey, releaseModifiers } from "../arrowkeys.js";

const NONE = { control: false, platform: false, alt: false, shift: false, function: false };
const key = (k, mods = {}) => ({ key: k, keystroke: k, modifiers: { ...NONE, ...mods } });
const cx = { notify() {} };

assert.deepEqual(arrowKeyAction(key("right", { platform: true }), 1), { kind: "create", direction: "right" }, "Cmd+Arrow adds flowchart nodes");
assert.deepEqual(arrowKeyAction(key("up", { control: true }), 1), { kind: "create", direction: "up" }, "Ctrl+Arrow adds flowchart nodes");
assert.deepEqual(arrowKeyAction(key("left", { platform: true }), 3), { kind: "create", direction: "left" }, "Cmd+Arrow is taken even when it can add nothing, so it never nudges");
assert.deepEqual(arrowKeyAction(key("down", { alt: true }), 1), { kind: "navigate", direction: "down" }, "Alt+Arrow with one element selected moves to the next node");
assert.deepEqual(arrowKeyAction(key("down", { alt: true }), 2), { kind: "nudge", dx: 0, dy: 1 }, "Alt+Arrow with several selected nudges, as in Excalidraw");
assert.deepEqual(arrowKeyAction(key("left"), 1), { kind: "nudge", dx: -1, dy: 0 }, "a plain arrow nudges by 1");
assert.deepEqual(arrowKeyAction(key("up", { shift: true }), 1), { kind: "nudge", dx: 0, dy: -5 }, "Shift+Arrow nudges by 5");
assert.deepEqual(arrowKeyAction(key("right", { platform: true, shift: true }), 1), { kind: "nudge", dx: 5, dy: 0 }, "Cmd+Shift+Arrow nudges by 5, as Excalidraw lets it through");
assert.equal(arrowKeyAction(key("a", { platform: true }), 1), null, "other keys are not arrow keys");

// A made-up diagram: box "a" with a label, linked to box "b"; a free arrow "loose"; arrow "tail" from "a" to nowhere.
function diagram() {
  const a = { id: "a", type: "rectangle", x: 0, y: 0, width: 100, height: 60, version: 2, boundElements: [{ id: "a-label", type: "text" }, { id: "ab", type: "arrow" }] };
  const label = { id: "a-label", type: "text", x: 30, y: 20, width: 40, height: 20, containerId: "a" };
  const b = { id: "b", type: "rectangle", x: 300, y: 0, width: 100, height: 60, boundElements: [{ id: "ab", type: "arrow" }] };
  const ab = { id: "ab", type: "arrow", x: 106, y: 30, width: 188, height: 0, points: [[0, 0], [188, 0]], startBinding: { elementId: "a", fixedPoint: [1.06, 0.5] }, endBinding: { elementId: "b", fixedPoint: [-0.06, 0.5] } };
  const loose = { id: "loose", type: "arrow", x: 0, y: 200, width: 50, height: 0, points: [[0, 0], [50, 0]], startBinding: null, endBinding: null };
  return [a, label, b, ab, loose];
}
const byId = (changes) => Object.fromEntries(changes.map((el) => [el.id, el]));
{
  const c = byId(nudgeChanges(diagram(), ["a"], 0, 5));
  assert.deepEqual([c.a.y, c["a-label"].y, c.ab.y, c.ab.points[1]], [5, 25, 35, [188, -5]], "a nudged box takes its label, and its arrow's bound end follows as in a drag");
  assert.equal(c.b, undefined, "the box at the arrow's other end stays");
}
{
  const c = byId(nudgeChanges(diagram(), ["ab"], 1, 0));
  assert.deepEqual(Object.keys(c), [], "a selected arrow bound to unselected boxes stays where it is, as in Excalidraw");
  const both = byId(nudgeChanges(diagram(), ["a", "b", "ab"], 1, 0));
  assert.deepEqual([both.a.x, both.b.x, both.ab.x, both.ab.startBinding.elementId], [1, 301, 107, "a"], "an arrow selected with both its boxes moves whole and stays bound");
  assert.equal(byId(nudgeChanges(diagram(), ["loose"], 0, -1)).loose.y, 199, "an unbound arrow nudges");
}

// A pane with box "a" selected, whose writes are recorded.
function pane(selected = ["a"]) {
  const edits = [];
  return { scene: { raw: diagram() }, selected, flowchart: null, edits, doc: { edit: (changes) => edits.push(changes) } };
}
{
  const p = pane();
  p.flowchart = nextFlowchart(p, "down");
  assert.deepEqual([p.flowchart.direction, p.flowchart.count, p.flowchart.changes.length], ["down", 1, 3], "the first Cmd+Arrow shows one node and its link");
  p.flowchart = nextFlowchart(p, "down");
  assert.deepEqual([p.flowchart.count, p.flowchart.changes.length], [2, 5], "the same arrow again shows one more sibling");
  p.flowchart = nextFlowchart(p, "left");
  assert.deepEqual([p.flowchart.direction, p.flowchart.count], ["left", 1], "another direction starts over with one node that way");
  assert.deepEqual(p.edits, [], "nothing is written while Cmd is held");
  releaseModifiers(p, { ...NONE, platform: true }, cx);
  assert.equal(p.edits.length, 0, "a modifier change that still holds Cmd writes nothing");
  const { changes, first } = p.flowchart;
  releaseModifiers(p, NONE, cx);
  assert.deepEqual([p.edits, p.selected, p.flowchart], [[changes], [first], null], "letting go of Cmd writes the pending nodes in one write and selects the first");
  releaseModifiers(p, NONE, cx);
  assert.equal(p.edits.length, 1, "with nothing pending, letting go writes nothing");
}
{
  const p = pane(["ab"]);
  assert.equal(nextFlowchart(p, "right"), null, "an arrow grows no flowchart");
  assert.equal(nextFlowchart(pane(["a", "b"]), "right"), null, "two selected grow no flowchart");
}
{
  const p = pane();
  arrowKey(p, { kind: "navigate", direction: "right" }, cx);
  assert.deepEqual(p.selected, ["b"], "Alt+Right selects the linked node to the right");
  arrowKey(p, { kind: "navigate", direction: "right" }, cx);
  assert.deepEqual(p.selected, ["b"], "with nothing further that way the selection stays");
  arrowKey(p, { kind: "nudge", dx: 1, dy: 0 }, cx);
  assert.equal(p.edits.length, 1, "a nudge is one write");
  p.flowchart = nextFlowchart(p, "down");
  arrowKey(p, { kind: "nudge", dx: 5, dy: 0 }, cx);
  assert.equal(p.edits.length, 1, "Cmd+Shift+Arrow does not nudge while nodes are pending");
}
console.log("arrowkeys ok");
