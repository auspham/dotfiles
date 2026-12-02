import assert from "node:assert/strict";
import { parseGrid, isGridKey, gridLines } from "../grid.js";
import { parseScene } from "../scene.js";
import { writeAppState } from "../write.js";

const key = (k, modifiers = {}) => ({ key: k, modifiers: { control: false, platform: false, alt: false, shift: false, ...modifiers } });
const grid = { on: true, size: 20, step: 5 };
const pane = { width: 300, height: 200 };

assert.deepEqual(parseGrid({}), { on: false, size: 20, step: 5 }, "a file with no grid settings has it off, with Excalidraw's size 20 and step 5");
assert.deepEqual(parseGrid({ gridModeEnabled: true, gridSize: 10, gridStep: 2 }), { on: true, size: 10, step: 2 }, "the file's grid size and step are used");
assert.deepEqual(parseGrid({ gridModeEnabled: "yes", gridSize: -4, gridStep: "x" }), { on: false, size: 20, step: 5 }, "a bad value falls back to the default");
assert.equal(parseScene(JSON.stringify({ elements: [], appState: { gridModeEnabled: true } })).scene.grid.on, true, "the scene carries the grid state of the file");

assert.deepEqual([isGridKey(key("'", { platform: true }), true), isGridKey(key("'", { control: true }), false)], [true, true], "Cmd+' on a Mac and Ctrl+' elsewhere toggle the grid");
assert.deepEqual([isGridKey(key("'", { control: true }), true), isGridKey(key("'", { platform: true }), false), isGridKey(key("'"), true), isGridKey(key("'", { platform: true, shift: true }), true), isGridKey(key("a", { platform: true }), true)], [false, false, false, false, false], "other chords do not");

{
  const { strong, minor } = gridLines({ x: 0, y: 0, zoom: 1 }, pane, grid);
  assert.deepEqual(strong.xs, [0.5, 100.5, 200.5, 300.5], "at 100% a strong line falls every 5th cell, 100 px apart");
  assert.deepEqual(minor.xs.slice(0, 4), [20.5, 40.5, 60.5, 80.5], "minor lines fall between them every 20 px");
  assert.equal(minor.xs.length + strong.xs.length, 16, "every 20 px across 300 px, 0 to 300, is a line");
  assert.deepEqual([strong.width, minor.width], [1, 1], "lines are 1 px wide at 100%");
}
{
  const { strong, minor } = gridLines({ x: 50, y: 0, zoom: 2 }, pane, grid);
  assert.ok(strong.xs.includes(50.5) && strong.xs.includes(250.5) && !strong.xs.includes(150.5), "lines follow the pan and the zoom: scene 0 is at 50 px and strong ones are 200 px apart at 2x");
  assert.ok(minor.xs.includes(90.5) && minor.xs.includes(130.5), "minor lines are 40 px apart at 2x");
}
{
  const { strong, minor } = gridLines({ x: -130, y: 0, zoom: 1 }, pane, grid);
  assert.deepEqual(strong.xs, [70.5, 170.5, 270.5], "panning left moves the strong lines with the scene");
  assert.ok(minor.xs.every((x) => x >= -21 && x <= 321), "only lines in view are listed, give or take a cell");
}
{
  const { strong, minor } = gridLines({ x: 0, y: 0, zoom: 0.4 }, { width: 400, height: 200 }, grid);
  assert.equal(minor.xs.length + minor.ys.length, 0, "minor lines are dropped once they are under 10 px apart");
  assert.deepEqual(strong.xs.slice(0, 3), [0.5, 40.5, 80.5], "the strong lines stay, 100 scene px or 40 px apart at 0.4x");
  assert.equal(strong.width, 1, "a strong line is still 1 px wide at 0.4x");
  assert.equal(gridLines({ x: 0, y: 0, zoom: 0.1 }, pane, grid).strong.width, 0.4, "far out a strong line is thinner than 1 px");
}
{
  const { strong, minor } = gridLines({ x: 0, y: 0, zoom: 1 }, pane, { on: true, size: 20, step: 1 });
  assert.equal(strong.xs.length + strong.ys.length, 0, "a step of 1 has no strong lines");
  assert.equal(minor.xs.length, 16, "and every line is minor");
  assert.equal(gridLines({ x: 0, y: 0, zoom: 1 }, pane, { on: true, size: 50, step: 2 }).strong.xs[1], 100.5, "the file's size and step set the lines");
}

{
  const text = JSON.stringify({ type: "excalidraw", elements: [{ id: "a", type: "rectangle", x: 1 }], appState: { viewBackgroundColor: "#fff", gridSize: 20 }, files: { f: 1 } });
  const file = { text, reads: 0 };
  const io = { readTextFile: async () => file.text, writeTextFile: async (_p, next, expected) => { if (expected !== file.text) throw new Error("stale"); file.text = next; } };
  await writeAppState("/d.excalidraw", { gridModeEnabled: true }, io);
  const after = JSON.parse(file.text), before = JSON.parse(text);
  assert.deepEqual(after.appState, { ...before.appState, gridModeEnabled: true }, "the toggle sets gridModeEnabled and keeps the other appState fields");
  assert.deepEqual([after.elements, after.files], [before.elements, before.files], "the elements and files are left as they were");
  await writeAppState("/d.excalidraw", { gridModeEnabled: false }, io);
  assert.equal(JSON.parse(file.text).appState.gridModeEnabled, false, "turning it off writes false");
}
{
  const text = JSON.stringify({ elements: [] });
  const file = { text, raced: false };
  const io = {
    readTextFile: async () => file.text,
    writeTextFile: async (_p, next, expected) => {
      if (!file.raced) { file.raced = true; file.text = JSON.stringify({ elements: [{ id: "n" }] }); }
      if (expected !== file.text) throw new Error("stale");
      file.text = next;
    },
  };
  await writeAppState("/d.excalidraw", { gridModeEnabled: true }, io);
  assert.deepEqual(JSON.parse(file.text), { elements: [{ id: "n" }], appState: { gridModeEnabled: true } }, "a file changed between read and write is read again and its change kept");
}
console.log("grid ok");
