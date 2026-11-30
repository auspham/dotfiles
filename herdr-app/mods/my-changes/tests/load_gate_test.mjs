import assert from "node:assert/strict";
import { refreshAction } from "../load_gate.js";

const repoA = JSON.stringify({ cwd: "/work/a", on: null }), plain = JSON.stringify({ cwd: "/tmp", on: null });
assert.equal(refreshAction(null, repoA), "start", "with no load running, a refresh loads at once");
assert.equal(refreshAction(repoA, repoA), "wait", "a second refresh for the same folder waits for the running load");
assert.equal(refreshAction(repoA, plain), "start", "focusing another folder loads it at once instead of waiting on the old folder's load");
console.log("load gate ok");
