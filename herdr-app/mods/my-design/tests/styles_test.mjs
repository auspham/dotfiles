import assert from "node:assert/strict";
import { copiedStyle, pasteStyleChanges } from "../styles.js";

const byId = (changes) => Object.fromEntries(changes.map((el) => [el.id, el]));

// A made-up board: a red dashed rectangle "src" with a big label, a plain diamond "dst" with a small label and a free text "t".
const src = { id: "src", type: "rectangle", x: 0, y: 0, width: 100, height: 60, strokeColor: "#e03131", backgroundColor: "#ffc9c9", fillStyle: "solid", strokeWidth: 4, strokeStyle: "dashed", opacity: 60, roughness: 0, roundness: { type: 3 }, boundElements: [{ type: "text", id: "src-label" }] };
const srcLabel = { id: "src-label", type: "text", x: 20, y: 5, width: 60, height: 50, text: "Big", originalText: "Big", fontSize: 40, fontFamily: 5, textAlign: "left", lineHeight: 1.25, strokeColor: "#2f9e44", containerId: "src" };
const dst = { id: "dst", type: "diamond", x: 300, y: 0, width: 100, height: 100, strokeColor: "#1e1e1e", backgroundColor: "transparent", strokeWidth: 1, strokeStyle: "solid", opacity: 100, roundness: null, boundElements: [{ type: "text", id: "dst-label" }] };
const dstLabel = { id: "dst-label", type: "text", x: 330, y: 40, width: 40, height: 25, text: "Hi there", originalText: "Hi there", fontSize: 20, fontFamily: 8, textAlign: "center", lineHeight: 1.25, strokeColor: "#1e1e1e", containerId: "dst" };
const free = { id: "t", type: "text", x: 0, y: 200, width: 55, height: 25, text: "hello", originalText: "hello", fontSize: 20, fontFamily: 8, textAlign: "left", lineHeight: 1.25 };
const board = [src, srcLabel, dst, dstLabel, free];

{
  const copied = copiedStyle(board, ["dst", "src"]);
  assert.deepEqual(copied.map((el) => el.id), ["src", "src-label"], "Copy styles takes the first selected element in the file and its label");
  const c = byId(pasteStyleChanges(board, ["dst"], copied));
  assert.deepEqual([c.dst.strokeColor, c.dst.backgroundColor, c.dst.strokeWidth, c.dst.strokeStyle, c.dst.opacity], ["#e03131", "#ffc9c9", 4, "dashed", 60], "Paste styles gives the box's look to the selected element");
  assert.deepEqual(c.dst.roundness, { type: 2 }, "a diamond takes its own kind of round edges from a rounded rectangle");
  assert.deepEqual([c["dst-label"].strokeColor, c["dst-label"].fontSize, c["dst-label"].textAlign], ["#2f9e44", 40, "left"], "and its label the copied label's");
  assert.ok(c["dst-label"].height > dstLabel.height, "the label is measured again at its new size");
  assert.ok(c.dst.width > dst.width || c.dst.height > dst.height, "and the diamond grows to hold it");
  const t = byId(pasteStyleChanges(board, ["t"], copied)).t;
  assert.deepEqual([t.strokeColor, t.fontFamily, t.textAlign], ["#e03131", 5, "left"], "a free text takes the box's look, and Excalidraw's default font since the box has none");
  assert.deepEqual(pasteStyleChanges(board, ["dst"], null), [], "nothing copied pastes nothing");
}
console.log("styles ok");
