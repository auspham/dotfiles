// The selection and the click of the text being typed, found on the lines as they are drawn (aligned as the saved text is). Pure: no herdr imports, so node can test it.

import { lineWidth } from "./build.js";
import { caretSpot, lineOffset, shownText } from "./caret.js";

/**
 * The rectangles a selection covers, in scene units from the text's top left: one per line it touches, from the selection's start or the line's start to the selection's end or the line's end. Empty lines get none.
 * @param {string} typed @param {{ start: number, end: number }} range @param {Parameters<typeof caretSpot>[2]} text
 * @returns {{ x: number, y: number, width: number, height: number }[]}
 */
export function selectionRects(typed, range, text) {
  const from = caretSpot(typed, Math.min(range.start, range.end), text);
  const to = caretSpot(typed, Math.max(range.start, range.end), text);
  const lines = shownText(typed, text).split("\n");
  const rects = [];
  for (let row = Math.round(from.y / from.height); row <= Math.round(to.y / to.height); row++) {
    const left = lineOffset(text, lines[row]);
    const x = row * from.height === from.y ? from.x : left;
    const right = row * from.height === to.y ? to.x : left + lineWidth(lines[row], text.fontSize);
    if (right > x) rects.push({ x, y: row * from.height, width: right - x, height: from.height });
  }
  return rects;
}

/** The offset in the typed text nearest a point (scene units from the text's top left): the caret spot on the point's line that is closest across. @param {string} typed @param {{ x: number, y: number }} point @param {Parameters<typeof caretSpot>[2]} text */
export function offsetAt(typed, point, text) {
  let best = 0, bestMiss = Infinity;
  for (let offset = 0; offset <= typed.length; offset++) {
    const spot = caretSpot(typed, offset, text);
    // A line's distance outweighs any distance across it.
    const miss = Math.abs(spot.y + spot.height / 2 - point.y) * 1e6 + Math.abs(spot.x - point.x);
    if (miss >= bestMiss) continue;
    best = offset;
    bestMiss = miss;
  }
  return best;
}
