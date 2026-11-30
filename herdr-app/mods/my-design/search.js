// Find on canvas, as Excalidraw's SearchMenu: every place the query is in a text or a label, the one in focus, and the view centred on it. searchbox.js draws the box.
// No herdr imports, so node can test it.

/** @typedef {{ id: string, index: number }} Match */
/** @typedef {{ focus: number, typing: boolean }} Search */

/** Every place the query is, as a case-insensitive literal, in the texts and labels from top to bottom; an empty query finds nothing. @param {object[]} elements raw @param {string} query @returns {Match[]} */
export function findMatches(elements, query) {
  if (!query) return [];
  const needle = query.toLowerCase();
  const texts = elements.filter((el) => el.type === "text").sort((a, b) => a.y - b.y);
  const matches = [];
  for (const el of texts) {
    const text = (el.originalText ?? el.text ?? "").toLowerCase();
    for (let at = text.indexOf(needle); at !== -1; at = text.indexOf(needle, at + needle.length)) matches.push({ id: el.id, index: at });
  }
  return matches;
}

/** The match in focus once Enter, Shift+Enter or an arrow steps on, wrapping round at either end. @param {number} focus @param {number} count @param {boolean} back */
export const stepFocus = (focus, count, back) => (count ? (focus + (back ? count - 1 : 1)) % count : 0);

/** The focus kept within the matches there are now, since the file can change under an open search. @param {number} focus @param {number} count */
export const clampFocus = (focus, count) => Math.min(Math.max(focus, 0), Math.max(count - 1, 0));

/** The view at the same zoom with the box in the middle of the pane. @param {import("./view.js").View} view @param {import("./bounds.js").Box} box @param {{ width: number, height: number }} size */
export function centreOn(view, box, size) {
  return { x: size.width / 2 - (box.x + box.width / 2) * view.zoom, y: size.height / 2 - (box.y + box.height / 2) * view.zoom, zoom: view.zoom };
}

/** The count line: "2 / 5" for the match in focus, and nothing to say before a query. @param {number} focus @param {number} count @param {string} query */
export function countLabel(focus, count, query) {
  if (!query) return "";
  return count ? `${focus + 1} / ${count}` : "No matches";
}

/** True for Cmd or Ctrl+F, which opens Find as in Excalidraw. @param {import("gpui-kit").KeyEvent} e */
export const isFindKey = (e) => (e.modifiers.control || e.modifiers.platform) && !e.modifiers.alt && !e.modifiers.shift && e.key === "f";

/** Opens Find with the query box taking the keyboard, or with it open already gives the box the keyboard again with the query selected, so typing replaces it. @param {import("./main.js").default} pane */
export function openSearch(pane, cx) {
  pane.search = pane.search ?? { focus: 0, typing: true };
  pane.query.focus();
  pane.query.set_selected_range({ start: 0, end: pane.query.value().length });
  cx.notify();
}

/** Closes Find and gives the keyboard back to the canvas. @param {import("./main.js").default} pane */
export function closeSearch(pane, cx) {
  pane.search = null;
  pane.focus.focus();
  cx.notify();
}

/** Puts the match `focus` in focus and centres the view on its text. @param {import("./main.js").default} pane @param {number} focus */
export function focusMatch(pane, focus, cx) {
  const matches = pane.scene ? findMatches(pane.scene.raw, pane.query.value()) : [];
  pane.search = { ...pane.search, focus: clampFocus(focus, matches.length) };
  const el = matches.length ? pane.scene.raw.find((e) => e.id === matches[pane.search.focus].id) : null;
  if (el && pane.view && pane.size) pane.view = centreOn(pane.view, { x: el.x, y: el.y, width: el.width, height: el.height }, pane.size);
  cx.notify();
}

const PREVIEW_BEFORE = 2;
const PREVIEW_AFTER = 5;
const PREVIEW_MAX_BEFORE = 20;

/**
 * A match's row text, as Excalidraw's getMatchPreview: a couple of words before it, at most 20 characters, the match as written, and five words after, with "…" where the text goes on. Line breaks read as spaces.
 * @param {string} text @param {number} index @param {number} length @returns {{ before: string, match: string, after: string }}
 */
export function matchPreview(text, index, length) {
  // The word the match starts in counts as well, since the query can start mid-word.
  const words = text.slice(0, index).split(/\s+/);
  const kept = words.slice(-(PREVIEW_BEFORE + 1)).join(" ");
  const before = kept.slice(-PREVIEW_MAX_BEFORE);
  const rest = text.slice(index + length).split(/\s+/);
  const after = rest.slice(0, PREVIEW_AFTER + 1).join(" ");
  const moreBefore = words.length > PREVIEW_BEFORE + 1 || before.length < kept.length;
  return { before: (moreBefore ? "…" : "") + before, match: text.slice(index, index + length), after: after + (rest.length > PREVIEW_AFTER + 1 ? "…" : "") };
}
