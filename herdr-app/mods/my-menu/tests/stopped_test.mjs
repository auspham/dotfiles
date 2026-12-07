import assert from "node:assert/strict";
import { stoppedIn, resumeLabel, resumeLine } from "../stopped.js";

const term = (address, space, session, shell, over = {}) => ({
  address, state: "live", labels: { "herdr.space": space, ...(session ? { "claude.session": session } : {}) }, program: { shell }, ...over,
});

const all = [
  term("t1", "sp1", "s1", true),
  term("t2", "sp1", "s2", false),
  term("t3", "sp1", null, true),
  term("t4", "sp2", "s4", true),
  term("t5", "sp1", "s5", true, { state: "exited" }),
  term("t6", "sp1", "s6", true, { labels: { "herdr.space": "sp1", "claude.session": "s6", role: "coordinator" } }),
  { address: "t7", state: "live", labels: { "herdr.space": "sp1", "claude.session": "s7" } },
];

assert.deepEqual(stoppedIn(all, "sp1").map((s) => s.address), ["t1", "t6"], "a session terminal at a shell prompt is stopped, coordinators included");
assert.deepEqual(stoppedIn(all, "sp1")[0], { address: "t1", session: "s1" }, "each carries its session id");
assert.equal(stoppedIn(all, "sp1").some((s) => s.address === "t2"), false, "a terminal still running Claude is not stopped");
assert.equal(stoppedIn(all, "sp1").some((s) => s.address === "t3"), false, "a plain shell without a session is left alone");
assert.equal(stoppedIn(all, "sp1").some((s) => s.address === "t4"), false, "another space's terminals are left alone");
assert.equal(stoppedIn(all, "sp1").some((s) => s.address === "t5"), false, "a finished terminal is not resumed");
assert.equal(stoppedIn(all, "sp1").some((s) => s.address === "t7"), false, "a terminal with no program info is not assumed stopped");
assert.deepEqual(stoppedIn([], "sp1"), [], "no terminals means nothing to resume");
assert.equal(resumeLabel(1), "Resume 1 agent");
assert.equal(resumeLabel(3), "Resume 3 agents");
assert.equal(resumeLine({ address: "t1", session: "abc-123" }), "claude --resume abc-123");
console.log("my-menu stopped: all checks passed");
