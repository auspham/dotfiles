import assert from "node:assert/strict";
import { STROKES, BACKGROUNDS } from "../colors.js";

const HEX = /^#[0-9a-f]{6}$/;

assert.deepEqual(STROKES.slice(0, 5), ["#1e1e1e", "#e03131", "#2f9e44", "#1971c2", "#f08c00"], "strokes start with the five original picks");
assert.deepEqual(BACKGROUNDS.slice(0, 5), ["transparent", "#ffc9c9", "#b2f2bb", "#a5d8ff", "#ffec99"], "backgrounds start with the five original picks");
assert.equal(new Set(STROKES).size, STROKES.length, "no stroke colour repeats");
assert.equal(new Set(BACKGROUNDS).size, BACKGROUNDS.length, "no background colour repeats");
assert.ok(STROKES.every((c) => HEX.test(c)), "every stroke is a lowercase hex colour");
assert.ok(BACKGROUNDS.every((c) => c === "transparent" || HEX.test(c)), "every background is transparent or a lowercase hex colour");
assert.ok(STROKES.length > 5 && BACKGROUNDS.length > 5, "both lists offer more than the original five");
console.log("colors ok");
