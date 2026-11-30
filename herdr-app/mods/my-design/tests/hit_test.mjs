import assert from "node:assert/strict";
import { parseElement } from "../scene.js";
import { hitTest } from "../hit.js";

const el = (fields) => parseElement({ strokeWidth: 2, backgroundColor: "transparent", ...fields });
const filled = el({ id: "filled", type: "rectangle", x: 0, y: 0, width: 100, height: 60, backgroundColor: "#a5d8ff" });
const hollow = el({ id: "hollow", type: "rectangle", x: 200, y: 0, width: 100, height: 60 });
const label = el({ id: "label", type: "text", x: 220, y: 20, width: 60, height: 25, text: "Hi", containerId: "hollow" });
const arrow = el({ id: "arrow", type: "arrow", x: 100, y: 30, points: [[0, 0], [100, 0]], endArrowhead: "arrow" });
const frame = el({ id: "frame", type: "frame", x: -50, y: -50, width: 400, height: 500, name: "F" });
const ellipse = el({ id: "ellipse", type: "ellipse", x: 0, y: 100, width: 100, height: 100, backgroundColor: "#ffec99" });
const ring = el({ id: "ring", type: "ellipse", x: 200, y: 100, width: 100, height: 100 });
const diamond = el({ id: "diamond", type: "diamond", x: 0, y: 300, width: 100, height: 100, backgroundColor: "#ffffff" });
// Excalidraw keeps a frame after its children in the file.
const scene = [filled, hollow, label, arrow, ellipse, ring, diamond, frame];
const at = (x, y, zoom = 1) => hitTest(scene, { x, y }, zoom);

assert.equal(at(50, 30), "filled", "a click inside a filled shape selects it");
assert.equal(at(250, 10), "hollow", "a click inside an unfilled labelled shape, away from its label, selects it");
assert.equal(at(201, 5), "hollow", "a click on an unfilled shape's outline selects it");
assert.equal(at(240, 32), "hollow", "a click on text bound to a container selects the container");
assert.equal(at(150, 34), "arrow", "a click near an arrow's line selects it");
assert.equal(at(150, 42), null, "a click well off an arrow's line misses it");
assert.equal(at(150, 42, 0.5), "arrow", "the hit distance is in screen px, so it grows in scene units when zoomed out");
assert.equal(at(-49, 0), "frame", "a click on a frame's border selects the frame");
assert.equal(at(-20, 80), null, "a click inside a frame on empty space selects nothing, though the frame is on top");
assert.equal(at(50, 150), "ellipse", "a click inside a filled ellipse selects it");
assert.equal(at(5, 105), null, "a click in an ellipse's box corner, outside the ellipse, misses it");
assert.equal(at(250, 150), null, "a click inside an unfilled ellipse misses it");
assert.equal(at(250, 101), "ring", "a click on an unfilled ellipse's outline selects it");
assert.equal(at(50, 350), "diamond", "a click inside a filled diamond selects it");
assert.equal(at(5, 305), null, "a click in a diamond's box corner, outside the diamond, misses it");
assert.equal(hitTest([filled, { ...filled, id: "top" }], { x: 50, y: 30 }, 1), "top", "of two overlapping elements the later one, on top, wins");
assert.equal(hitTest([], { x: 0, y: 0 }, 1), null);
{
  const pen = el({ id: "pen", type: "freedraw", x: 500, y: 500, points: [[0, 0], [100, 0]], simulatePressure: true });
  assert.equal(hitTest([pen], { x: 550, y: 510 }, 1), "pen", "a click on a pen stroke's thick body selects it, not only on its centre line");
  assert.equal(hitTest([pen], { x: 550, y: 530 }, 1), null, "a click well clear of a pen stroke selects nothing");
}
{
  const bare = el({ id: "bare", type: "rectangle", x: 400, y: 0, width: 100, height: 60 });
  assert.equal(hitTest([bare], { x: 450, y: 30 }, 1), null, "a click inside an unfilled unlabelled shape, away from its outline, selects nothing");
  assert.equal(hitTest([bare], { x: 450, y: 30 }, 1, ["bare"]), "bare", "a click anywhere inside a selected shape's box hits it, filled or not");
  assert.equal(hitTest([bare], { x: 395, y: 30 }, 1, ["bare"]), "bare", "the selected box reaches the hit threshold past its edges");
  const small = el({ id: "small", type: "rectangle", x: 430, y: 20, width: 20, height: 20, backgroundColor: "#a5d8ff" });
  assert.equal(hitTest([small, bare], { x: 440, y: 30 }, 1, ["bare"]), "small", "a selected box on top hit only inside its box gives way to the shape under the click");
  assert.equal(hitTest([small, bare], { x: 470, y: 30 }, 1, ["bare"]), "bare", "where nothing else is under the click the selected box is hit");
}
{
  const triangle = [[0, 0], [100, 0], [50, 80], [0, 0]];
  const line = (fields) => el({ type: "line", x: 600, y: 0, points: triangle, ...fields });
  const p = { x: 650, y: 30 };
  assert.equal(hitTest([line({ id: "loop", backgroundColor: "#ffec99" })], p, 1), "loop", "a click inside a filled line closed into a loop selects it");
  assert.equal(hitTest([line({ id: "empty" })], p, 1), null, "an unfilled closed loop is hit only near its line");
  assert.equal(hitTest([line({ id: "open", backgroundColor: "#ffec99", points: triangle.slice(0, 3) })], p, 1), null, "a filled line left open has no inside");
  const arrow = el({ id: "loopArrow", type: "arrow", x: 600, y: 0, points: triangle, backgroundColor: "#ffec99" });
  assert.equal(hitTest([arrow], p, 1), null, "a click inside an arrow never selects it, even closed and filled");
  const diagonal = el({ id: "diagonal", type: "arrow", x: 0, y: 0, points: [[0, 0], [100, 100]] });
  assert.equal(hitTest([diagonal], { x: 90, y: 10 }, 1, ["diagonal"]), null, "a lone selected two-point arrow shows no box, so its box corner misses it");
  const other = el({ id: "other", type: "rectangle", x: 300, y: 300, width: 10, height: 10 });
  assert.equal(hitTest([diagonal, other], { x: 90, y: 10 }, 1, ["diagonal", "other"]), null, "nor does it in a multi-selection");
}
console.log("hit ok");
