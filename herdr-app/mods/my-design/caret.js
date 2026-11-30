// Where the caret goes while typing. The textarea draws its own caret in the theme's foreground, which is near white and lost on the canvas, so the pane draws one in the text's colour, as Excalidraw's browser caret is. Pure: no herdr imports, so node can test it.

import { lineWidth, LINE_HEIGHT } from "./build.js";

const isSpace = (c) => c !== undefined && /\s/.test(c);

/**
 * Where a caret at `offset` (UTF-16) in the typed text sits, in scene units from the text's top left, and how tall it is.
 * A label's textarea wraps as its saved `text` is wrapped (editorBox sizes it so), so the caret is found on those lines; a free text's textarea does not wrap.
 * @param {string} typed @param {number} offset @param {{ text: string, containerId: string | null, fontSize: number, lineHeight?: number }} text
 */
export function caretSpot(typed, offset, text) {
  const wrapped = text.containerId ? text.text : typed;
  let i = 0, j = 0, line = 0, start = 0;
  const nextLine = () => { line++; j++; start = j; };
  while (i < offset) {
    if (typed[i] === wrapped[j]) {
      if (typed[i] === "\n") nextLine();
      else j++;
      i++;
    } else if (wrapped[j] === "\n" && !isSpace(typed[i])) nextLine();
    // A space the wrap dropped at a break.
    else i++;
  }
  // Just before a word the wrap moved down, the caret is at the start of its new line.
  if (wrapped[j] === "\n" && typed[i] !== undefined && !isSpace(typed[i])) nextLine();
  const height = text.fontSize * (text.lineHeight ?? LINE_HEIGHT);
  return { x: lineWidth(wrapped.slice(start, j), text.fontSize), y: line * height, height };
}
