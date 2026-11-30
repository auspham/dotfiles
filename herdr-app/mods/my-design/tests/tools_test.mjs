import assert from "node:assert/strict";
import { TOOLS, toolForKey, isLockKey, toolAfter } from "../tools.js";

const key = (k, modifiers = {}) => ({ key: k, modifiers: { control: false, platform: false, alt: false, ...modifiers } });

assert.deepEqual(TOOLS.map((t) => t.id), ["hand", "select", "rectangle", "diamond", "ellipse", "arrow", "line", "freedraw", "text", "eraser"], "the tools come in Excalidraw's toolbar order, with no Note tool: notes come from the right-click menu");
assert.deepEqual(TOOLS.map((t) => t.number), [null, "1", "2", "3", "4", "5", "6", "7", "8", "0"], "each tool after Hand shows Excalidraw's number, with 9 left to the missing Image tool");
{
  const letters = { h: "hand", v: "select", r: "rectangle", d: "diamond", o: "ellipse", a: "arrow", l: "line", p: "freedraw", t: "text", e: "eraser" };
  for (const [k, tool] of Object.entries(letters)) assert.equal(toolForKey(key(k)), tool, `${k} picks ${tool}`);
  const numbers = { 1: "select", 2: "rectangle", 3: "diamond", 4: "ellipse", 5: "arrow", 6: "line", 7: "freedraw", 8: "text", 0: "eraser" };
  for (const [k, tool] of Object.entries(numbers)) assert.equal(toolForKey(key(k)), tool, `${k} picks ${tool}`);
  assert.equal(toolForKey(key("9")), null, "9 picks nothing, since there is no Image tool");
  assert.equal(toolForKey(key("q")), null, "q is Lock, not a tool");
  assert.equal(toolForKey(key("n")), null, "n picks nothing now the Note tool is gone");
  assert.equal(toolForKey(key("r", { platform: true })) ?? toolForKey(key("2", { control: true })), null, "with Cmd or Ctrl a key is a shortcut, not a tool");
}
assert.equal(isLockKey(key("q")), true, "q toggles Lock");
assert.equal(isLockKey(key("q", { alt: true })), false, "Alt+q does not");
{
  assert.equal(toolAfter("rectangle", false), "select", "unlocked, drawing a box goes back to Selection");
  assert.equal(toolAfter("text", false), "select", "unlocked, placing a text goes back to Selection");
  assert.equal(toolAfter("rectangle", true), "rectangle", "locked, the box tool stays on for the next box");
  assert.equal(toolAfter("line", true), "line", "locked, the line tool stays on");
  for (const tool of ["freedraw", "eraser", "hand"]) assert.equal(toolAfter(tool, false), tool, `${tool} stays on even unlocked, as in Excalidraw`);
  assert.equal(toolAfter("select", true), "select", "Selection stays Selection");
}
console.log("tools ok");
