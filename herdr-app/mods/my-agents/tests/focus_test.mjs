import assert from "node:assert/strict";
import { showAgent } from "../focus.js";

const panes = [
  { pane: "pT", tab: "tb1", zoomed: false },
  { pane: "pD", tab: "tb1", zoomed: true },
  { pane: "pA", tab: "tb2", zoomed: false },
  { pane: "pB", tab: "tb2", zoomed: false },
];
const spaces = [{ id: "sp1", tabs: [{ id: "tb1" }] }, { id: "sp2", tabs: [{ id: "tb2" }] }];

assert.deepEqual(showAgent("pT", panes, spaces), [["space.select", { id: "sp1" }], ["tab.select", { id: "tb1" }]], "a tab with another pane zoomed is shown, so that pane stays zoomed");
assert.deepEqual(showAgent("pA", panes, spaces), [["pane.focus", { pane: "pA" }]], "a tab with nothing zoomed focuses the agent's pane");
assert.deepEqual(showAgent("pD", panes, spaces), [["pane.focus", { pane: "pD" }]], "the zoomed pane itself is focused as before");
assert.deepEqual(showAgent("pX", panes, spaces), [["pane.focus", { pane: "pX" }]], "an unknown pane is left to herdr");
console.log("my-agents focus: all checks passed");
