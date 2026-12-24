import assert from "node:assert/strict";
import { parseGrid, chooseGrid, isGridKey, gridLines } from "../grid.js";
import { parseScene } from "../scene.js";

const key = (k, modifiers = {}) => ({ key: k, modifiers: { control: false, platform: false, alt: false, shift: false, ...modifiers } });
const grid = { size: 20, step: 5 };
const pane = { width: 300, height: 200 };

assert.deepEqual(parseGrid({}), { size: 20, step: 5 }, "a file with no grid settings gets Excalidraw's size 20 and step 5");
assert.deepEqual(parseGrid({ gridModeEnabled: true, gridSize: 10, gridStep: 2 }), { size: 10, step: 2 }, "the file's grid size and step are used and its gridModeEnabled is not");
assert.deepEqual(parseGrid({ gridSize: -4, gridStep: "x" }), { size: 20, step: 5 }, "a bad value falls back to the default");
assert.deepEqual(parseScene(JSON.stringify({ elements: [], appState: { gridModeEnabled: true, gridSize: 10 } })).scene.grid, { size: 10, step: 5 }, "the scene carries the file's grid spacing, not whether the grid shows");

assert.equal(chooseGrid(undefined), false, "with nothing picked the grid is off");
assert.deepEqual([chooseGrid(true), chooseGrid(false)], [true, false], "the person's pick turns it on or off");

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
  const { strong, minor } = gridLines({ x: 0, y: 0, zoom: 1 }, pane, { size: 20, step: 1 });
  assert.equal(strong.xs.length + strong.ys.length, 0, "a step of 1 has no strong lines");
  assert.equal(minor.xs.length, 16, "and every line is minor");
  assert.equal(gridLines({ x: 0, y: 0, zoom: 1 }, pane, { size: 50, step: 2 }).strong.xs[1], 100.5, "the file's size and step set the lines");
}

console.log("grid ok");
