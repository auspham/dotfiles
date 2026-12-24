import assert from "node:assert/strict";
import { lockChanges } from "../lock.js";
import { pressSelection, rightClickSelection, selectAll } from "../select.js";
import { parseScene } from "../scene.js";

const byId = (changes) => Object.fromEntries(changes.map((el) => [el.id, el]));

// A made-up board: a red dashed rectangle "src" with a big label, a plain diamond "dst" with a small label and a free text "t".
const src = { id: "src", type: "rectangle", x: 0, y: 0, width: 100, height: 60, strokeColor: "#e03131", backgroundColor: "#ffc9c9", fillStyle: "solid", strokeWidth: 4, strokeStyle: "dashed", opacity: 60, roughness: 0, roundness: { type: 3 }, boundElements: [{ type: "text", id: "src-label" }] };
const srcLabel = { id: "src-label", type: "text", x: 20, y: 5, width: 60, height: 50, text: "Big", originalText: "Big", fontSize: 40, fontFamily: 5, textAlign: "left", lineHeight: 1.25, strokeColor: "#2f9e44", containerId: "src" };
const dst = { id: "dst", type: "diamond", x: 300, y: 0, width: 100, height: 100, strokeColor: "#1e1e1e", backgroundColor: "transparent", strokeWidth: 1, strokeStyle: "solid", opacity: 100, roundness: null, boundElements: [{ type: "text", id: "dst-label" }] };
const dstLabel = { id: "dst-label", type: "text", x: 330, y: 40, width: 40, height: 25, text: "Hi there", originalText: "Hi there", fontSize: 20, fontFamily: 8, textAlign: "center", lineHeight: 1.25, strokeColor: "#1e1e1e", containerId: "dst" };
const free = { id: "t", type: "text", x: 0, y: 200, width: 55, height: 25, text: "hello", originalText: "hello", fontSize: 20, fontFamily: 8, textAlign: "left", lineHeight: 1.25 };
const board = [src, srcLabel, dst, dstLabel, free];

{
  const locked = lockChanges(board, ["src"]);
  assert.deepEqual(locked.changes.map((el) => [el.id, el.locked]), [["src", true], ["src-label", true]], "Lock locks the selection and its label in one write");
  assert.deepEqual(locked.selected, [], "and clears the selection, as in Excalidraw");
  const lockedBoard = board.map((el) => byId(locked.changes)[el.id] ?? el);
  const unlocked = lockChanges(lockedBoard, ["src", "dst"]);
  assert.deepEqual([unlocked.changes.every((el) => !el.locked), unlocked.selected], [true, ["src", "dst"]], "with one locked, it unlocks them all and keeps the selection");
  const scene = parseScene(JSON.stringify({ elements: lockedBoard })).scene.elements;
  const press = pressSelection(scene, [], { point: { x: 50, y: 30 }, zoom: 1, shift: false });
  assert.deepEqual([press.selected, press.kind], [[], "box"], "a click on a locked box passes through it: nothing is selected or moved");
  assert.equal(selectAll(scene).includes("src"), false, "Select all leaves it out");
  const right = rightClickSelection(scene, ["dst"], { point: { x: 50, y: 30 }, zoom: 1 });
  assert.deepEqual([right.kind, right.selected], ["element", ["src"]], "a right-click on it selects it and opens the element menu, to unlock it");
  assert.deepEqual(rightClickSelection(scene, ["src", "dst"], { point: { x: 350, y: 50 }, zoom: 1 }).selected, ["src", "dst"], "a right-click on a selected element keeps the selection");
  assert.equal(rightClickSelection(scene, [], { point: { x: 900, y: 900 }, zoom: 1 }).kind, "canvas", "a right-click on empty canvas opens the canvas menu");
}
console.log("lock ok");
