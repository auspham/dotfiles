import assert from "node:assert/strict";
import { cornerRadius, diamondPoints, dashArray, isLoop, arrowheadPoints, cornerCut } from "../geometry.js";
import { fitView, toScreen, toScene, zoomAt, panBy, wheelView, MIN_ZOOM, MAX_ZOOM } from "../view.js";

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);

assert.equal(cornerRadius(80, { type: 3, value: null }), 20, "roundness 3 on a small box is a quarter of the short side");
assert.equal(cornerRadius(200, { type: 3, value: null }), 32, "roundness 3 caps the radius at 32 past 128 px");
assert.equal(cornerRadius(200, { type: 3, value: 10 }), 10, "roundness 3 with its own value caps at that value");
assert.equal(cornerRadius(200, { type: 2, value: null }), 50, "roundness 2 is always a quarter");
assert.equal(cornerRadius(200, null), 0, "no roundness is a sharp corner");
assert.deepEqual(diamondPoints(100, 60), [[51, 0], [100, 31], [51, 60], [0, 31]], "diamond corners sit where Excalidraw puts them");
assert.deepEqual(dashArray("dashed", 2), [8, 10], "dashed is 8 on, 8 + width off");
assert.deepEqual(dashArray("dotted", 2), [1.5, 8], "dotted is 1.5 on, 6 + width off");
assert.equal(dashArray("solid", 2), null);
assert.ok(isLoop([[0, 0], [50, 0], [50, 50], [3, 3]]), "a line ending within 8 px of its start is a loop");
assert.ok(!isLoop([[0, 0], [50, 50]]), "two points are never a loop");

const head = arrowheadPoints([[0, 0], [100, 0]], "end", "arrow");
assert.deepEqual(head.tip, [100, 0], "an end arrowhead points at the last point");
near(head.left[0], 100 - 25 * Math.cos(Math.PI / 9), "an arrow head is 25 long at 20 degrees");
near(head.left[1], -head.right[1], "an arrow head is symmetric about its line");
const start = arrowheadPoints([[0, 0], [100, 0]], "start", "triangle");
near(start.left[0], 15 * Math.cos((25 * Math.PI) / 180), "a triangle head is 15 long at 25 degrees, at the first point for start");
const short = arrowheadPoints([[0, 0], [10, 0]], "end", "arrow");
near(short.left[0], 10 - 5 * Math.cos(Math.PI / 9), "a short last segment shrinks the head to half its length");
assert.equal(arrowheadPoints([[0, 0]], "end", "arrow"), null, "a one-point arrow has no head");
assert.deepEqual(cornerCut([0, 0], [100, 0], [100, 100]), [[84, 0], [100, 16]], "an elbow bend is rounded 16 px each side");
assert.deepEqual(cornerCut([0, 0], [10, 0], [10, 100]), [[5, 0], [10, 5]], "a short leg rounds by half its length");

const fit = fitView({ x: 0, y: 0, width: 200, height: 100 }, { width: 1000, height: 600 });
assert.deepEqual(fit, { x: 400, y: 250, zoom: 1 }, "a small diagram is centred at 100%, not blown up");
const big = fitView({ x: 0, y: 0, width: 2000, height: 100 }, { width: 1080, height: 600 });
assert.equal(big.zoom, 0.5, "a wide diagram is zoomed out to fit inside 40 px padding");
assert.equal(fitView({ x: 0, y: 0, width: 1e9, height: 1 }, { width: 100, height: 100 }).zoom, MIN_ZOOM, "fit never zooms out past the minimum");
assert.equal(fitView(null, { width: 100, height: 80 }).zoom, 1, "an empty scene fits at 100%");
const view = { x: 30, y: -20, zoom: 2 };
assert.deepEqual(toScene(view, toScreen(view, { x: 7, y: 9 })), { x: 7, y: 9 }, "scene to screen and back is the same point");
const zoomed = zoomAt(view, { x: 300, y: 200 }, 1.5);
assert.equal(zoomed.zoom, 3);
assert.deepEqual(toScreen(zoomed, toScene(view, { x: 300, y: 200 })), { x: 300, y: 200 }, "zooming keeps the point under the pointer still");
assert.equal(zoomAt(view, { x: 0, y: 0 }, 1000).zoom, MAX_ZOOM, "zoom stops at the maximum");
assert.deepEqual(panBy(view, 5, -5), { x: 35, y: -25, zoom: 2 }, "panning moves the view by the scroll distance");
{
  assert.deepEqual(wheelView(view, { x: 0, y: 0 }, { x: 5, y: -5 }, false), panBy(view, 5, -5), "a wheel turn pans by its delta");
  assert.ok(wheelView(view, { x: 0, y: 0 }, { x: 0, y: 100 }, true).zoom > view.zoom, "a wheel turn while zooming zooms in or out around the pointer");
}
console.log("geometry ok");
