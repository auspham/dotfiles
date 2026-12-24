import assert from "node:assert/strict";
import { pinchView, toScene, MIN_ZOOM, MAX_ZOOM } from "../view.js";

const view = { x: 30, y: -20, zoom: 2 };
const at = { x: 100, y: 80 };
const near = (a, b, behaviour) => assert.ok(Math.abs(a - b) < 1e-9, `${behaviour}: ${a} is not ${b}`);

const out = pinchView(view, at, 0.1);
near(out.zoom, 2.2, "a pinch of 0.1 makes the drawing 10% larger");
near(toScene(out, at).x, toScene(view, at).x, "pinching out keeps the point under the pointer still, across");
near(toScene(out, at).y, toScene(view, at).y, "pinching out keeps the point under the pointer still, down");

const back = pinchView(view, at, -0.1);
near(back.zoom, 1.8, "a pinch of -0.1 makes the drawing 10% smaller");
near(toScene(back, at).x, toScene(view, at).x, "pinching in keeps the point under the pointer still, across");
near(toScene(back, at).y, toScene(view, at).y, "pinching in keeps the point under the pointer still, down");

assert.equal(pinchView(view, at, 100).zoom, MAX_ZOOM, "a pinch out stops at the largest zoom");
assert.equal(pinchView(view, at, -2).zoom, MIN_ZOOM, "a pinch in past nothing stops at the smallest zoom");
console.log("pinch ok");
