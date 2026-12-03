// Wraps styled spans of comment text to a width in px, in the comment font's fixed advance. Pure: no herdr imports, so node can test it.

import { ADVANCE_EM, BODY_PX } from "./comment_font.js";

/** @typedef {import("./markdown_inline.js").Span} Span */
/** @typedef {Span[]} TextLine */

const STYLES = /** @type {const} */ (["code", "bold", "italic", "link"]);

// Glyphs past Latin-1 (CJK, emoji, symbols) fall back to another font that may draw them twice as wide; counting two cells errs wide, which only costs slack.
const cells = (ch) => ((ch.codePointAt(0) ?? 0) > 0xff ? 2 : 1);

/** Estimated px width of a run of text in the comment font. @param {string} s @param {number} [size] font px */
export const textPx = (s, size = BODY_PX) => [...s].reduce((w, ch) => w + cells(ch), 0) * ADVANCE_EM * size;

/** @param {Span} a @param {Span} b */
const sameStyle = (a, b) => STYLES.every((k) => Boolean(a[k]) === Boolean(b[k]));

/** The line with neighbouring spans of one style joined, as the view draws one box per span. @param {TextLine} line @returns {TextLine} */
function merge(line) {
  const out = [];
  for (const sp of line) {
    const last = out[out.length - 1];
    if (last && sameStyle(last, sp)) last.s += sp.s; else out.push({ ...sp });
  }
  return out;
}

/** Where a line may break before the character at `i`: after a space, or after a hyphen inside a token. @param {Span[]} chars @param {number} i */
const canBreak = (chars, i) => {
  const prev = chars[i - 1].s, cur = chars[i].s;
  return (prev === " " && cur !== " ") || (prev === "-" && cur !== " " && cur !== "-");
};

/** Wraps one line of spans to `width` px at font `size`, the way the app's text view does: a character past the edge sends the text since the last break point to the next line, so a word moves down when the space after it will not fit. With no break point on the line the text is cut at that character, which leaves a long token's tail, or a space, to start the next line. An empty line stays one empty line. @param {Span[]} spans @param {number} width @param {number} [size] @returns {TextLine[]} */
export function wrapSpans(spans, width, size = BODY_PX) {
  const limit = Math.max(60, width), chars = spans.flatMap((sp) => [...sp.s].map((c) => ({ ...sp, s: c })));
  const edge = [0];
  for (const ch of chars) edge.push(edge[edge.length - 1] + textPx(ch.s, size));
  const out = [];
  let start = 0, soft = 0;
  chars.forEach((_ch, i) => {
    if (i > start && canBreak(chars, i)) soft = i;
    if (i === start || edge[i + 1] - edge[start] <= limit) return;
    const cut = soft > start ? soft : i;
    out.push(merge(chars.slice(start, cut)));
    start = cut;
  });
  return [...out, merge(chars.slice(start))];
}
