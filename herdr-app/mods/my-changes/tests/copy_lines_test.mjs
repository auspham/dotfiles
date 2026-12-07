import assert from "node:assert/strict";
import { copyText, copyHit, isCopyKey, COPY_W } from "../copy_lines.js";

const unified = [
  { kind: "@", text: "@@ -1,3 +1,3 @@" },
  { kind: " ", number: 1, text: "const a = 1;" },
  { kind: "-", number: 2, text: "const b = 2;" },
  { kind: "+", number: 2, text: "const b = 3;" },
  { kind: " ", number: 3, text: " " },
  { kind: "-", number: 4, text: "gone();" },
];

assert.equal(copyText(unified, { from: 1, to: 4 }, false), "const a = 1;\nconst b = 3;\n", "copies the new side joined by newlines, with blank lines empty");
assert.equal(copyText(unified, { from: 3, to: 1 }, false), "const a = 1;\nconst b = 3;", "copies a backwards pick in order");
assert.equal(copyText(unified, { from: 5, to: 5 }, false), "gone();", "copies the old text of a removed-only pick");
assert.equal(copyText(unified, { from: 0, to: 0 }, false), "", "copies nothing for a hunk header");
assert.equal(copyText(unified, { from: 0, to: 2 }, false), "const a = 1;", "skips headers and removed lines next to kept ones");

const del = { kind: "-", text: "old();" }, add = { kind: "+", text: "new();" }, ctx = { kind: " ", text: "keep();" };
const split = [{ kind: "pair", left: ctx, right: ctx }, { kind: "pair", left: del, right: add }, { kind: "pair", left: del, right: null }];
assert.equal(copyText(split, { from: 0, to: 2, side: "left" }, true), "keep();\nold();\nold();", "copies the left side when the left was picked");
assert.equal(copyText(split, { from: 0, to: 2, side: "right" }, true), "keep();\nnew();", "copies the right side when the right was picked");
assert.equal(copyText(split, { from: 2, to: 2, side: "right" }, true), "old();", "falls back to the other side when the picked side is empty");
assert.equal(copyText(split, { from: 1, to: 1 }, true), "new();", "defaults to the new side in split view");

assert.equal(copyHit(1000 - COPY_W, 1000), true, "hits the Copy chip at the row's right end");
assert.equal(copyHit(10, 1000), false, "misses the chip on the rest of the row");

const press = (key, m) => ({ key, modifiers: { control: false, platform: false, alt: false, shift: false, ...m } });
assert.equal(isCopyKey(press("c", { platform: true }), true, false), true, "Cmd+C copies on macOS");
assert.equal(isCopyKey(press("c", { control: true }), true, false), false, "Ctrl+C is not Copy on macOS");
assert.equal(isCopyKey(press("c", { control: true }), false, false), true, "Ctrl+C copies elsewhere");
assert.equal(isCopyKey(press("c", { platform: true }), true, true), false, "Cmd+C is left to the input while typing");
console.log("copy_lines ok");
