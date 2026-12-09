import assert from "node:assert/strict";
import { markRange, stableLine } from "../marks.js";

assert.equal(markRange("branch", null, "abc123"), "branch", "a rebase moves the fork sha but not the Branch key");
assert.equal(markRange("work", null, "HEAD"), "work");
assert.equal(markRange("review", "snap1", "snap1..tree"), "snap1", "Since review follows its snapshot");
assert.equal(markRange("review", null, "HEAD"), "HEAD");
assert.equal(markRange("commit", null, "parent9"), "parent9");

assert.equal(stableLine("@@ -10,4 +12,5 @@ function f() {"), "@@ function f() {", "hunk numbers are dropped, the context name stays");
assert.equal(stableLine("+@@ -1 +1 @@"), "+@@ -1 +1 @@", "a changed line that looks like a header is left alone");
assert.equal(stableLine(" context"), " context");
