// Excalidraw's text wrapping (wrapText in element/textWrapping.ts), measured in Comic Shanns. Pure: no herdr imports, so node can test it.

import { lineWidth } from "./build.js";

const isSpace = (c) => /\s/.test(c);
const OPENING = /[<([{]/;
const CLOSING = /[>)\]}.,:;!?…/]/;

/** A line cut where Excalidraw may break it: before and after whitespace, after a hyphen, and between closing and opening punctuation, as in "f(a)[b]". Its CJK and emoji rules are left out. @param {string} line */
export function breakTokens(line) {
  const tokens = [];
  let token = "";
  for (const c of line.normalize("NFC")) {
    const last = token.at(-1);
    if (token && (isSpace(c) || isSpace(last) || last === "-" || (CLOSING.test(last) && OPENING.test(c)))) {
      tokens.push(token);
      token = "";
    }
    token += c;
  }
  if (token) tokens.push(token);
  return tokens;
}

/** The text with every line wider than maxWidth broken into lines that fit, as Excalidraw stores a label's `text`. @param {string} text */
export function wrapText(text, fontSize, maxWidth) {
  if (!Number.isFinite(maxWidth) || maxWidth < 0) return text;
  const lines = text.split("\n").flatMap((line) => (lineWidth(line, fontSize) <= maxWidth ? [line] : wrapLine(line, fontSize, maxWidth)));
  return lines.join("\n");
}

// Whitespace always joins the line; a word that does not fit starts the next one, and a word wider than a whole line is cut by character.
function wrapLine(line, fontSize, maxWidth) {
  const lines = [];
  const tokens = breakTokens(line);
  let current = "";
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i];
    if (isSpace(token) || lineWidth(current + token, fontSize) <= maxWidth) {
      current += token;
      i++;
    } else if (!current) {
      const pieces = wrapWord(token, fontSize, maxWidth);
      lines.push(...pieces.slice(0, -1));
      current = pieces.at(-1) ?? "";
      i++;
    } else {
      // The same token is tried again on the new line.
      lines.push(current.trimEnd());
      current = "";
    }
  }
  if (current) lines.push(trimLine(current, fontSize, maxWidth));
  return lines;
}

function wrapWord(word, fontSize, maxWidth) {
  const lines = [];
  let current = "";
  for (const c of word) {
    if (lineWidth(current + c, fontSize) <= maxWidth) {
      current += c;
      continue;
    }
    if (current) lines.push(current);
    current = c;
  }
  if (current) lines.push(current);
  return lines;
}

// The last line keeps only as much of its trailing whitespace as fits.
function trimLine(line, fontSize, maxWidth) {
  if (lineWidth(line, fontSize) <= maxWidth) return line;
  const match = line.match(/^(.+?)(\s+)$/);
  let trimmed = match ? match[1] : line.trimEnd();
  for (const c of match ? match[2] : "") {
    if (lineWidth(trimmed + c, fontSize) > maxWidth) break;
    trimmed += c;
  }
  return trimmed;
}
