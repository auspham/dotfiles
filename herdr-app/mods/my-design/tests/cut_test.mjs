import assert from "node:assert/strict";
import { cutPolyline } from "../cut.js";

const box = { x: 4, y: -2, width: 2, height: 4 };

assert.deepEqual(cutPolyline([[0, 0], [10, 0]], box), [[[0, 0], [4, 0]], [[6, 0], [10, 0]]], "a line through the box is split into the two pieces outside it");
assert.deepEqual(cutPolyline([[0, 5], [10, 5]], box), [[[0, 5], [10, 5]]], "a line missing the box is unchanged");
assert.deepEqual(cutPolyline([[4.5, 0], [5.5, 0]], box), [], "a line fully inside the box is dropped");
assert.deepEqual(cutPolyline([[0, 0], [5, 0]], box), [[[0, 0], [4, 0]]], "a line ending inside the box keeps only the part outside");
assert.deepEqual(cutPolyline([[0, 0], [5, 0], [5, 8]], box), [[[0, 0], [4, 0]], [[5, 2], [5, 8]]], "a bend inside the box is cut away with the line around it");
assert.deepEqual(cutPolyline([[0, 0], [2, 0], [2, 5]], box), [[[0, 0], [2, 0], [2, 5]]], "a bend outside the box stays a single piece");
