import assert from "node:assert/strict";
import { findMatches, stepFocus, clampFocus, centreOn, countLabel, isFindKey, matchPreview } from "../search.js";
import { toScreen } from "../view.js";

const text = (id, y, originalText, extra = {}) => ({ id, type: "text", x: 0, y, width: 80, height: 20, text: originalText, originalText, ...extra });
const box = { id: "box", type: "rectangle", x: 0, y: 0, width: 100, height: 60 };
const scene = [text("low", 300, "Cache the result"), box, text("label", 100, "cache miss, then CACHE fill", { containerId: "box" }), text("top", 0, "Start")];

assert.deepEqual(findMatches(scene, "cache"), [{ id: "label", index: 0 }, { id: "label", index: 17 }, { id: "low", index: 0 }], "every place the query is, any case, in texts and labels from top to bottom");
assert.deepEqual(findMatches(scene, ""), [], "an empty query finds nothing");
assert.deepEqual(findMatches(scene, "x+y"), [], "the query is literal, so a character a pattern would read as special matches only itself");
assert.deepEqual(findMatches([text("w", 0, "a long\nlabel", { originalText: "a long label" })], "long label"), [{ id: "w", index: 2 }], "a wrapped label is found as it was typed");
assert.deepEqual(findMatches([{ id: "old", type: "text", x: 0, y: 0, text: "no original" }], "original"), [{ id: "old", index: 3 }], "a text with no originalText is found by its text");
assert.deepEqual(findMatches([box], "box"), [], "shapes are not searched");

assert.deepEqual([stepFocus(0, 3, false), stepFocus(2, 3, false), stepFocus(0, 3, true)], [1, 0, 2], "Enter steps on and Shift+Enter back, wrapping round at either end");
assert.equal(stepFocus(0, 0, false), 0, "with no matches there is nothing to step to");
assert.deepEqual([clampFocus(5, 2), clampFocus(1, 0)], [1, 0], "a focus past the matches left after the file changed falls back to the last");

{
  const view = { x: 10, y: -20, zoom: 2 };
  const size = { width: 800, height: 600 };
  const next = centreOn(view, { x: 100, y: 50, width: 80, height: 20 }, size);
  assert.deepEqual(toScreen(next, { x: 140, y: 60 }), { x: 400, y: 300 }, "the view centres the match in the pane");
  assert.equal(next.zoom, 2, "and keeps its zoom");
}
assert.deepEqual([countLabel(1, 5, "a"), countLabel(0, 0, "a"), countLabel(0, 0, "")], ["2 / 5", "No matches", ""], "the count reads which match of how many, says when there are none, and is empty before a query");

const NONE = { control: false, platform: false, alt: false, shift: false, function: false };
const key = (k, mods = {}) => ({ key: k, keystroke: k, modifiers: { ...NONE, ...mods } });
assert.deepEqual([isFindKey(key("f", { platform: true })), isFindKey(key("f", { control: true })), isFindKey(key("f")), isFindKey(key("f", { platform: true, shift: true }))], [true, true, false, false], "Cmd or Ctrl+F opens Find; F alone and Cmd+Shift+F do not");

assert.deepEqual(matchPreview("Cache the result", 0, 5), { before: "", match: "Cache", after: " the result" }, "a match at the start shows the words after it");
assert.deepEqual(matchPreview("one two three four five six seven eight nine ten", 19, 4), { before: "…three four ", match: "five", after: " six seven eight nine ten" }, "a long text shows two words before and five after, with … where it goes on");
assert.deepEqual(matchPreview("a b\nwrapped\nlabel x y z w v u", 4, 7), { before: "a b ", match: "wrapped", after: " label x y z w…" }, "line breaks read as spaces");
assert.equal(matchPreview("supercalifragilisticexpialidocious word", 35, 4).before, "…isticexpialidocious ", "the words before are cut to 20 characters");
