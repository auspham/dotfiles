import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseScene, parseElement, parseColor, touchesFile, applyChanges, reuseElements } from "../scene.js";
import { elementBounds, sceneBounds } from "../bounds.js";

const fixture = readFileSync(new URL("./fixtures/flow.excalidraw", import.meta.url), "utf8");
const { scene, error } = parseScene(fixture);
assert.equal(error, null, "a made-up diagram parses");
assert.ok(scene.elements.length > 20, "its elements are all kept");
assert.equal(scene.background, "#ffffff", "the canvas takes appState.viewBackgroundColor");
assert.ok(!scene.elements.some((el) => el.id === "gone-1"), "deleted elements are not drawn");
const ids = scene.elements.map((el) => el.id);
assert.ok(ids.indexOf("frame-1") < ids.indexOf("round-1"), "elements keep their file order, which is paint order");

const text = scene.elements.find((el) => el.id === "note-1");
assert.deepEqual([text.text, text.fontFamily, text.textAlign, text.verticalAlign, text.lineHeight], ["Left aligned\nsecond line", 8, "left", "top", 1.25], "text keeps its lines, font and alignment");
const round = scene.elements.find((el) => el.id === "round-1");
assert.deepEqual([round.roundness, round.backgroundColor, round.strokeStyle], [{ type: 3, value: null }, "#a5d8ff", "dotted"], "a rounded, filled, dotted rectangle keeps those fields");
assert.equal(scene.elements.find((el) => el.id === "faded-1").opacity, 40, "opacity is kept");
assert.equal(scene.elements.find((el) => el.id === "frame-1").name, "Made-up frame", "a frame keeps its name");

assert.match(parseScene("{ nope").error, /^Not valid JSON/, "broken JSON gives an error, not a scene");
assert.equal(parseScene("{\"elements\": 3}").scene, null, "a file without an elements list is refused");
assert.equal(parseScene("[]").scene, null, "a JSON array is not a scene");
assert.equal(parseScene("{\"elements\": []}").scene.background, "#ffffff", "a scene without appState draws on white");

const base = { id: "a", type: "rectangle", x: 1, y: 2 };
assert.equal(parseElement({ ...base, type: "image" }), null, "types the pane does not draw are left out");
assert.equal(parseElement({ ...base, x: "1" }), null, "an element whose position is not a number is left out");
assert.equal(parseElement({ ...base, id: 7 }), null, "an element without a string id is left out");
assert.equal(parseElement(null), null);
const loose = parseElement({ ...base, width: -40, strokeWidth: "wide", strokeStyle: "wavy", opacity: 400, strokeColor: "red", backgroundColor: "transparent", roundness: { type: "3" } });
assert.deepEqual([loose.width, loose.strokeWidth, loose.strokeStyle, loose.opacity, loose.strokeColor, loose.backgroundColor, loose.roundness],
  [40, 2, "solid", 100, "#1e1e1e", null, null], "bad fields fall back to Excalidraw's defaults instead of being trusted");
const arrow = parseElement({ ...base, type: "arrow", points: [[0, 0], [10, "x"], [20, 5], "bad"], endArrowhead: "arrow", elbowed: "yes" });
assert.deepEqual([arrow.points, arrow.startArrowhead, arrow.endArrowhead, arrow.elbowed], [[[0, 0], [20, 5]], null, "arrow", false], "an arrow keeps only its valid points");

assert.equal(parseColor("#ABC", null), "#aabbcc", "short hex colors are spelled out");
assert.equal(parseColor("#11223344", null), "#11223344", "colors with alpha are kept");
assert.equal(parseColor("transparent", "#000000"), null, "transparent is no color");
assert.equal(parseColor("rgb(0,0,0)", "#000000"), "#000000", "colors the pane cannot read fall back");

assert.deepEqual(elementBounds({ ...arrow, x: 100, y: 50, points: [[0, 0], [-30, 20], [40, -10]] }), { x: 70, y: 40, width: 70, height: 30 }, "an arrow's bounds come from its points, not its width and height");
assert.deepEqual(sceneBounds([{ ...base, x: 0, y: 0, width: 10, height: 10 }, { ...base, x: 20, y: -5, width: 5, height: 5 }]), { x: 0, y: -5, width: 25, height: 15 }, "a scene's bounds hold every element");
assert.equal(sceneBounds([]), null, "an empty scene has no bounds");

assert.ok(touchesFile(["/tmp/d/a.excalidraw"], "/tmp/d/a.excalidraw"), "a change to the file reloads it");
assert.ok(touchesFile(["/private/tmp/d/a.excalidraw"], "/tmp/d/a.excalidraw"), "a change reported under the folder's real path reloads it");
assert.ok(touchesFile(["/private/tmp/d"], "/tmp/d/a.excalidraw"), "the watched folder itself means reload");
assert.ok(!touchesFile(["/tmp/d/b.excalidraw", "/tmp/d/a.excalidraw.bak"], "/tmp/d/a.excalidraw"), "changes to other files in the folder are ignored");
{
  const rawRound = scene.raw.find((el) => el.id === "round-1");
  assert.equal(rawRound.seed, 1, "the raw elements keep every field, for edits");
  assert.ok(!scene.raw.some((el) => el.id === "gone-1"), "deleted elements are left out of the raw ones too");
  const added = { id: "new-1", type: "rectangle", x: 0, y: 0, width: 10, height: 10 };
  const next = applyChanges(scene, [{ ...rawRound, x: 5 }, { ...scene.raw.find((el) => el.id === "note-1"), isDeleted: true }, added]);
  assert.equal(next.elements.find((el) => el.id === "round-1").x, 5, "a changed element is drawn as changed");
  assert.ok(!next.elements.some((el) => el.id === "note-1") && !next.raw.some((el) => el.id === "note-1"), "an element changed to deleted goes");
  assert.equal(next.elements[next.elements.length - 1].id, "new-1", "a new element goes on top");
  const frame = scene.elements.find((el) => el.id === "frame-1");
  assert.equal(next.elements.find((el) => el.id === "frame-1"), frame, "an unchanged element keeps its parsed object");
}
{
  const pen = parseElement({ id: "pen", type: "freedraw", x: 0, y: 0, points: [[0, 0], ["bad", 1], [5, 5]], pressures: [0.1, 0.2, 0.3], simulatePressure: false });
  assert.deepEqual([pen.points, pen.pressures], [[[0, 0], [5, 5]], [0.1, 0.3]], "a freedraw keeps each pressure with its point when a bad point is dropped");
  assert.equal(pen.simulatePressure, false, "a freedraw with recorded pressures does not simulate them");
  const mouse = parseElement({ id: "m", type: "freedraw", x: 0, y: 0, points: [[0, 0], [5, 5]], pressures: [], simulatePressure: true });
  assert.deepEqual([mouse.simulatePressure, mouse.pressures], [true, [0.5, 0.5]], "a mouse freedraw simulates pressure; missing pressures read as the middle one");
}
{
  const first = parseScene(fixture).scene;
  const edited = JSON.parse(fixture);
  edited.elements.find((el) => el.id === "round-1").x += 10;
  const next = reuseElements(first, parseScene(JSON.stringify(edited)).scene);
  const changed = next.elements.filter((el, i) => el !== first.elements[i]).map((el) => el.id);
  assert.deepEqual(changed, ["round-1"], "a reload keeps the parsed object of every element that did not change, so the drawing cache keeps its paths");
  assert.equal(next.elements.find((el) => el.id === "round-1").x, first.elements.find((el) => el.id === "round-1").x + 10, "and parses the one that did");
  assert.equal(reuseElements(null, first), first, "a first load has nothing to reuse");
}
console.log("scene ok");
