import assert from "node:assert/strict";
import { newRectangle, newDiamond, newEllipse, newText, newArrow, newLine, newFreedraw, textSize, boxFromDrag, DEFAULT_STYLE } from "../build.js";

// The house style in one stroke colour.
const ink = (strokeColor) => ({ ...DEFAULT_STYLE, strokeColor });

{
  const rect = newRectangle({ x: 10, y: 20, width: 100, height: 50 }, ink("#1971c2"));
  assert.deepEqual(
    [rect.type, rect.roughness, rect.strokeWidth, rect.fillStyle, rect.backgroundColor, rect.roundness, rect.strokeColor],
    ["rectangle", 0, 2, "solid", "transparent", { type: 3 }, "#1971c2"],
    "a new rectangle has the house style: roughness 0, strokeWidth 2, solid fill, transparent background, rounded corners",
  );
  assert.deepEqual([rect.x, rect.y, rect.width, rect.height, rect.isDeleted, rect.boundElements], [10, 20, 100, 50, false, null]);
  assert.match(rect.id, /^[A-Za-z0-9_-]{21}$/, "a new element gets an Excalidraw-like id");
  assert.notEqual(newRectangle(rect, "#000").id, rect.id, "every new element gets its own id");
}
{
  const text = newText({ x: 5, y: 6 }, "hello", ink("#2f9e44"));
  assert.deepEqual(
    [text.fontFamily, text.fontSize, text.lineHeight, text.textAlign, text.verticalAlign, text.containerId, text.originalText, text.autoResize],
    [8, 20, 1.25, "left", "top", null, "hello", true],
    "a new free text is Comic Shanns 20 at line height 1.25, left and top aligned",
  );
  assert.deepEqual([text.x, text.y, text.width, text.height], [5, 6, 55, 25], "free text has its top left at the point and the font's size");
  const label = newText({ x: 100, y: 100 }, "hi", ink("#1e1e1e"), "box");
  assert.deepEqual([label.x, label.y, label.textAlign, label.verticalAlign, label.containerId], [89, 87.5, "center", "middle", "box"], "a label is centred on the point and names its container");
}
{
  assert.deepEqual(textSize("abc"), { width: 33, height: 25 }, "each ASCII character advances 0.55 em");
  assert.deepEqual(textSize("ab\nlonger\n"), { width: 66, height: 75 }, "the widest line sets the width and every line, even an empty last one, adds a line height");
  assert.equal(textSize("ñ").width, 12, "the few glyphs with another advance use their own");
  assert.equal(textSize("ab", 40, 1).height, 40, "the size follows the font size and line height");
  assert.equal(textSize("👍").width, 11, "a character outside the font counts once, not as two UTF-16 halves");
}
{
  const arrow = newArrow({ x: 10, y: 10 }, { x: 0, y: 40 }, ink("#e03131"));
  assert.deepEqual([arrow.x, arrow.y, arrow.points, arrow.width, arrow.height], [10, 10, [[0, 0], [-10, 30]], 10, 30], "a new arrow starts at its first point with points relative to it");
  assert.deepEqual([arrow.endArrowhead, arrow.startArrowhead, arrow.startBinding, arrow.elbowed, arrow.roughness], ["triangle", null, null, false, 0], "a new arrow has a triangle head and no bindings");
}
assert.deepEqual(boxFromDrag({ x: 50, y: 10 }, { x: 20, y: 30 }), { x: 20, y: 10, width: 30, height: 20 }, "a drag up or left still gives a box with a positive size");
{
  const pen = newFreedraw([{ x: 10, y: 20 }, { x: 4, y: 26 }, { x: 30, y: 22 }], ink("#2f9e44"));
  assert.deepEqual([pen.type, pen.x, pen.y, pen.points], ["freedraw", 10, 20, [[0, 0], [-6, 6], [20, 2]]], "a pen stroke starts at its first point with points relative to it, even left of it");
  assert.deepEqual([pen.width, pen.height], [26, 6], "its size is the box its points span");
  assert.deepEqual([pen.pressures, pen.simulatePressure, pen.lastCommittedPoint], [[], true, [20, 2]], "a mouse stroke records no pressures and has Excalidraw simulate them");
  assert.deepEqual([pen.strokeWidth, pen.roughness, pen.strokeColor, pen.roundness, pen.isDeleted], [2, 0, "#2f9e44", null, false], "a pen stroke has the house style");
}
{
  const box = { x: 10, y: 20, width: 100, height: 50 };
  for (const [make, type] of [[newDiamond, "diamond"], [newEllipse, "ellipse"]]) {
    const el = make(box, ink("#e03131"));
    assert.deepEqual(
      [el.type, el.x, el.y, el.width, el.height, el.roughness, el.strokeWidth, el.backgroundColor, el.roundness, el.strokeColor, el.boundElements],
      [type, 10, 20, 100, 50, 0, 2, "transparent", { type: 2 }, "#e03131", null],
      `a new ${type} fills its box in the house style, with the proportional roundness Excalidraw gives it`,
    );
  }
}
{
  const line = newLine({ x: 10, y: 10 }, { x: 0, y: 40 }, ink("#1971c2"));
  assert.deepEqual([line.type, line.x, line.y, line.points, line.width, line.height], ["line", 10, 10, [[0, 0], [-10, 30]], 10, 30], "a new line starts at its first point with points relative to it");
  assert.deepEqual([line.startArrowhead, line.endArrowhead, line.startBinding, line.endBinding, line.roughness, line.strokeColor], [null, null, null, null, 0, "#1971c2"], "a new line has no heads and binds nothing");
  assert.equal("elbowed" in line, false, "a line has no elbow field, as Excalidraw writes it");
}
{
  const style = { strokeColor: "#e03131", backgroundColor: "#ffec99", strokeWidth: 4, strokeStyle: "dotted", edges: "sharp", opacity: 60 };
  const box = newRectangle({ x: 0, y: 0, width: 10, height: 10 }, style);
  assert.deepEqual(
    [box.strokeColor, box.backgroundColor, box.fillStyle, box.strokeWidth, box.strokeStyle, box.roundness, box.opacity, box.roughness],
    ["#e03131", "#ffec99", "solid", 4, "dotted", null, 60, 0],
    "a new element takes the panel's style, still drawn clean",
  );
  assert.equal(newLine({ x: 0, y: 0 }, { x: 5, y: 5 }, style).roundness, null, "a new line takes sharp edges too");
  assert.equal(newText({ x: 0, y: 0 }, "hi", style).roundness, null, "text has no edges");
}
console.log("build ok");
