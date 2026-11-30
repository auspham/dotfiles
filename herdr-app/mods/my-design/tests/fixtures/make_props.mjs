// Writes props.excalidraw: a made-up sheet with every properties-panel setting applied by the pane's own edits, to check with `excalidraw render props.excalidraw`.
// Run: node herdr-app/mods/my-design/tests/fixtures/make_props.mjs herdr-app/mods/my-design/tests/fixtures/props.excalidraw
import { writeFileSync } from "node:fs";
import { newRectangle, newDiamond, newEllipse, newLine, newArrow, newFreedraw, newText, DEFAULT_STYLE } from "../../build.js";
import { styleChanges } from "../../edit.js";
import { setLabel } from "../../editing.js";
import { layerChanges } from "../../order.js";
import { mergeElements } from "../../write.js";

// Every change goes through mergeElements, as the pane's writes do, so a layer move reorders the array the way the file gets it.
let file = [];
const add = (changes, layer = null) => { file = mergeElements(file, changes, 1, layer).elements; return changes; };
const get = (id) => file.find((e) => e.id === id);
const box = (x, y) => ({ x, y, width: 110, height: 60 });
const restyle = (id, change) => add(styleChanges(file, id, change));
function labelled(make, x, y, text) {
  const el = add([make(box(x, y), DEFAULT_STYLE)])[0];
  add(setLabel(file, get(el.id), text, DEFAULT_STYLE));
  return el.id;
}

// Stroke: Excalidraw's top row, on a box and its label.
["#1e1e1e", "#e03131", "#2f9e44", "#1971c2", "#f08c00"].forEach((c, i) => restyle(labelled(newRectangle, i * 140, 0, c), { strokeColor: c }));
// Background: transparent and the four light fills.
["transparent", "#ffc9c9", "#b2f2bb", "#a5d8ff", "#ffec99"].forEach((c, i) => restyle(labelled(newRectangle, i * 140, 100, c), { backgroundColor: c }));
// Stroke width on a box, a line and a pen stroke.
[1, 2, 4].forEach((w, i) => {
  restyle(labelled(newRectangle, i * 140, 200, `width ${w}`), { strokeWidth: w });
  restyle(add([newLine({ x: 440 + i * 50, y: 200 }, { x: 470 + i * 50, y: 260 }, DEFAULT_STYLE)])[0].id, { strokeWidth: w });
  const points = [0, 1, 2, 3, 4].map((k) => ({ x: 600 + i * 40 + k * 6, y: 200 + k * 15 }));
  restyle(add([newFreedraw(points, DEFAULT_STYLE)])[0].id, { strokeWidth: w });
});
// Stroke style on a box, an ellipse and an arrow.
["solid", "dashed", "dotted"].forEach((s, i) => {
  restyle(labelled(newRectangle, i * 140, 300, s), { strokeStyle: s });
  restyle(add([newEllipse({ x: 440 + i * 80, y: 300, width: 60, height: 60 }, DEFAULT_STYLE)])[0].id, { strokeStyle: s });
  restyle(add([newArrow({ x: 700 + i * 40, y: 360 }, { x: 730 + i * 40, y: 300 }, DEFAULT_STYLE)])[0].id, { strokeStyle: s });
});
// Edges: sharp, then sharp and back to round, on a box and a diamond.
restyle(labelled(newRectangle, 0, 400, "sharp"), { edges: "sharp" });
const back = labelled(newRectangle, 140, 400, "round again");
restyle(back, { edges: "sharp" });
restyle(back, { edges: "round" });
restyle(labelled(newDiamond, 280, 400, "sharp"), { edges: "sharp" });
labelled(newDiamond, 420, 400, "round");
// Opacity, on a filled box and its label.
[10, 30, 60, 100].forEach((o, i) => {
  const id = labelled(newRectangle, i * 140, 500, `${o}%`);
  restyle(id, { backgroundColor: "#a5d8ff" });
  restyle(id, { opacity: o });
});
// Layers: three overlapping filled boxes drawn red, green, blue; then red to front, blue backward, red to back.
const layered = ["#ffc9c9", "#b2f2bb", "#a5d8ff"].map((c, i) => {
  const id = labelled(newRectangle, i * 50, 600 + i * 25, ["red", "green", "blue"][i]);
  restyle(id, { backgroundColor: c });
  return id;
});
for (const [id, move] of [[layered[0], "front"], [layered[2], "backward"], [layered[0], "back"]]) add(layerChanges(file, [id], move), { ids: [id], move });
add([newText({ x: 0, y: 720 }, "expect, bottom to top: red, blue, green", DEFAULT_STYLE)]);

writeFileSync(process.argv[2], JSON.stringify({ type: "excalidraw", version: 2, source: "my-design props check", elements: file, appState: { viewBackgroundColor: "#ffffff" }, files: {} }, null, 2));
