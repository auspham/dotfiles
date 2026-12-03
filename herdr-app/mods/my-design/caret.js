// Where the caret goes while typing. The textarea draws its own caret in the theme's foreground, which is near white and lost on the canvas, so the pane draws one in the text's colour, as Excalidraw's browser caret is. Pure: no herdr imports, so node can test it.

import { lineWidth, LINE_HEIGHT } from "./build.js";

const isSpace = (c) => c !== undefined && /\s/.test(c);
const ALIGN_SHARE = { center: 0.5, right: 1 };

/** True for a text whose width is fixed and which wraps to it: a label, or a free text given a width by a side handle. */
export const wraps = (text) => Boolean(text.containerId) || text.autoResize === false;

/** The lines as the textarea's box shows them: the saved wrapped text of a text that wraps, else as typed. */
export const shownText = (typed, text) => (wraps(text) ? text.text : typed);

/** How far a line starts from the text's left edge: nothing for left, half the spare width for centre, all of it for right, as the saved text is laid out. @param {{ textAlign?: string, width?: number, fontSize: number }} text */
export function lineOffset(text, line) {
  const share = ALIGN_SHARE[text.textAlign];
  return share ? share * Math.max(0, text.width - lineWidth(line, text.fontSize)) : 0;
}

/**
 * Where a caret at `offset` (UTF-16) in the typed text sits, in scene units from the text's top left, and how tall it is.
 * A textarea that wraps (a label, or a free text with a fixed width) wraps as its saved `text` is wrapped (editorBox sizes it so), so the caret is found on those lines; other free texts do not wrap.
 * @param {string} typed @param {number} offset @param {{ text: string, containerId: string | null, autoResize?: boolean, fontSize: number, lineHeight?: number, textAlign?: string, width?: number }} text
 */
export function caretSpot(typed, offset, text) {
  const wrapped = shownText(typed, text);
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
  const end = wrapped.indexOf("\n", start);
  const whole = wrapped.slice(start, end < 0 ? undefined : end);
  return { x: lineOffset(text, whole) + lineWidth(wrapped.slice(start, j), text.fontSize), y: line * height, height };
}
