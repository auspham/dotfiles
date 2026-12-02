// The grid under the drawing: one stroked path for the strong lines and one for the minor ones, in Excalidraw's colours.

import { div, PathBuilder } from "gpui-kit";
import { gridLines } from "./grid.js";
import { tint } from "./theme.js";

const STRONG = "#dddddd";
const MINOR = "#e5e5e5";

// One path of every line of a set across the pane; the minor ones dashed as Excalidraw dashes them (3 widths on, then the width and two px off).
function linesPath(set, size, dashed) {
  let b = PathBuilder.stroke(set.width);
  for (const x of set.xs) b = b.move_to(x, 0).line_to(x, size.height);
  for (const y of set.ys) b = b.move_to(0, y).line_to(size.width, y);
  return (dashed ? b.dash_array([3 * set.width, 2 + set.width]) : b).build();
}

/** The grid over the pane, or null when it is off or shows no lines. @param {import("./grid.js").Grid} grid @param {import("./view.js").View} view @param {{ width: number, height: number }} size */
export function drawGrid(grid, view, size) {
  if (!grid.on) return null;
  const lines = gridLines(view, size, grid);
  const kinds = [["minor", MINOR, true], ["strong", STRONG, false]].filter(([kind]) => lines[kind].xs.length + lines[kind].ys.length > 0);
  const painted = kinds.map(([kind, color, dashed]) => window.paint_path(linesPath(lines[kind], size, dashed), tint(color)).absolute().left(0).top(0).size_full());
  return div().absolute().left(0).top(0).size_full().children(painted);
}
