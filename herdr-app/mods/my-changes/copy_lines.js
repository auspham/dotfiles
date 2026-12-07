// What copying the picked diff lines gives: their code only, with no numbers or +/- markers. No herdr imports, so node can test it.

/** @typedef {{ kind: string, text: string }} Cell */
/** @typedef {{ kind: string, text?: string, left?: Cell | null, right?: Cell | null }} Row */

/** Width of the Copy chip at the right end of the Comment row. */
export const COPY_W = 56;

/** Blank code lines are drawn as one space. @param {string} text */
const code = (text) => (text === " " ? "" : text);

/** Whether a press at x, in px from the Comment row's left edge, lands on its Copy chip. @param {number} x @param {number} rowW */
export const copyHit = (x, rowW) => x >= rowW - COPY_W && x < rowW;

/** The code lines of the picked rows in a unified diff: the new side, or the removed lines when nothing but removed lines are picked. @param {Row[]} rows */
function unifiedLines(rows) {
  const cells = rows.filter((r) => r.kind === "+" || r.kind === "-" || r.kind === " ");
  const keep = cells.some((r) => r.kind !== "-") ? cells.filter((r) => r.kind !== "-") : cells;
  return keep.map((r) => code(r.text ?? ""));
}

/** The code lines of the picked rows in a split diff, from one side, or from the other when the picked side has none. @param {Row[]} rows @param {"left" | "right"} side */
function splitLines(rows, side) {
  const pairs = rows.filter((r) => r.kind === "pair");
  const from = (s) => pairs.map((r) => r[s]).filter(Boolean).map((c) => code(c.text));
  const wanted = from(side);
  return wanted.length ? wanted : from(side === "left" ? "right" : "left");
}

/** The text to copy for the picked rows from..to, joined with newlines. @param {Row[]} rows the rows the view shows @param {{ from: number, to: number, side?: "left" | "right" }} sel @param {boolean} split */
export function copyText(rows, sel, split) {
  const picked = rows.slice(Math.min(sel.from, sel.to), Math.max(sel.from, sel.to) + 1);
  return (split ? splitLines(picked, sel.side ?? "right") : unifiedLines(picked)).join("\n");
}

/** Whether a key is the platform's Copy and nothing is typed into a field. @param {{ key: string, modifiers: { control: boolean, platform: boolean, alt: boolean, shift: boolean } }} e @param {boolean} mac @param {boolean} typing */
export const isCopyKey = (e, mac, typing) => !typing && e.key.toLowerCase() === "c" && (mac ? e.modifiers.platform : e.modifiers.control) && !e.modifiers.alt && !e.modifiers.shift;
