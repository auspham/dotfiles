// The card an inline thread draws, part by part, and its height in px. The virtual list places rows by the heights the script states, so text is wrapped here and every part has a fixed height that comment_card_view.js draws exactly. Pure: no herdr imports, so node can test it.

import { waiting, isDraft } from "./comment_threads.js";
import { threadChip, agentName } from "./comment_status.js";
import { parseBlocks } from "./markdown_blocks.js";
import { plainText } from "./markdown_inline.js";
import { wrapSpans } from "./comment_wrap.js";
import { markdownRows, contentRows, firstRows, rowsHeight, MD } from "./comment_rows.js";

/** @typedef {import("./comment_threads.js").Thread} Thread */
/** @typedef {import("./comment_rows.js").Row} Row */
/** rows: the markdown laid out; queued: waits for Send all; more: rows of text hidden behind Show more. */
/** @typedef {{ who: "you" | "agent", name: string, at: number | null, rows: Row[], tone: "body" | "error", queued: boolean, more: number, id: string, text: string }} Post */
/** editor: the reply box is an open textarea of this many rows, writing in this mode. */
/** @typedef {{ mode: import("./comment_bar.js").WriteMode, rows: number }} Editor */
/** resolvable: the card has a Resolve button, in its own row or in the editor's action row. */
/** @typedef {{ head: string, chip: import("./comment_status.js").Chip, posts: Post[], foot: string, resolvable: boolean, editor: Editor | null }} Card */
/** write: the editor the open thread shows, if any. */
/** @typedef {{ collapsed: boolean, outdated: boolean, expanded: boolean, names: Record<string, string>, write?: Editor | null }} CardState */

// Px of each part; the view draws these. MARGIN is above and below the card, BORDER its top plus bottom edge.
export const PX = { margin: 6, border: 2, head: 34, pad: 10, meta: 22, gap: 4, line: 20, note: 18, foot: 50, act: 34, input: 34, marker: 34, padX: 14, indent: 26, maxW: 680, left: 40 };
// The editor's action row: button height, widths and the gap between the right-hand buttons, and the row, which has PX.pad above and below its buttons. The view draws these.
export const BTN = { h: 28, remove: 64, resolve: 76, queue: 108, gap: 8, row: 28 + 2 * PX.pad };
// Text past this many rows folds behind Show more until the thread is opened.
export const FOLD_LINES = 6;

/** "Line 2", "Lines 4-6" or "Line 2 (removed)". @param {import("./comment_anchor.js").Anchor} anchor */
export function headLabel(anchor) {
  const fresh = anchor.lines.filter((l) => l.side === "new").map((l) => l.n), list = fresh.length ? fresh : anchor.lines.map((l) => l.n);
  const lo = Math.min(...list), hi = Math.max(...list), span = lo === hi ? `Line ${lo}` : `Lines ${lo}-${hi}`;
  return fresh.length ? span : `${span} (removed)`;
}

/** The px a card's text may use, from the width it is drawn in. @param {number} width the list's width @param {number} left px before the card */
export const cardWidth = (width, left) => Math.max(200, Math.min(PX.maxW, width - left));

/** The rows the inline reply box shows for its text: wrapped as the textarea wraps it, between 2 and 8 like the bar's. @param {string} text @param {number} cardW */
export function inputRows(text, cardW) {
  const width = cardW - PX.border - 2 * PX.padX - 22;
  const n = text.split("\n").reduce((sum, line) => sum + wrapSpans([{ s: line }], width).length, 0);
  return Math.min(8, Math.max(2, n));
}

/** The px an inline reply box takes in the foot: PX.pad above the textarea and none below, the action row's own PX.pad being the gap under it. @param {number} rows */
export const editorHeight = (rows) => rows * PX.line + PX.input - PX.pad;

/** The buttons of an open editor's one action row, left to right, with where each starts and its width in px from the card's left edge. Delete sits on the left, Resolve and the primary button on the right. @param {number} cardW @param {boolean} resolvable @returns {{ op: "remove" | "resolve" | "queue", x: number, w: number }[]} */
export function actionRects(cardW, resolvable) {
  const edge = PX.border / 2 + PX.padX, queueX = cardW - edge - BTN.queue;
  const rects = [{ op: "remove", x: edge, w: BTN.remove }];
  if (resolvable) rects.push({ op: "resolve", x: queueX - BTN.gap - BTN.resolve, w: BTN.resolve });
  return [...rects, { op: "queue", x: queueX, w: BTN.queue }];
}

/** Which button a press at x, in px from the card's left edge, lands on, or null between them. @param {number} x @param {number} cardW @param {boolean} resolvable */
export const actionAt = (x, cardW, resolvable) => actionRects(cardW, resolvable).find((r) => x >= r.x && x < r.x + r.w)?.op ?? null;

/** @param {Card} c */
const footHeight = (c) => (c.editor ? editorHeight(c.editor.rows) + BTN.row : PX.foot);

/** @param {number} cardW */
const textWidth = (cardW) => cardW - PX.border - 2 * PX.padX - PX.indent;

/** @param {Omit<Post, "rows" | "more">} spec @param {number} width @param {boolean} expanded */
function post(spec, width, expanded) {
  const all = markdownRows(spec.text, width), n = contentRows(all), fold = !expanded && n > FOLD_LINES + 1;
  return { ...spec, rows: fold ? firstRows(all, FOLD_LINES) : all, more: fold ? n - FOLD_LINES : 0 };
}

/** The posts one exchange draws: the user's comment and, once there is one, the agent's answer or the failure. @param {import("./comment_threads.js").Exchange} e @param {number} width @param {CardState} s @param {string} id the exchange's, which each post's id starts with @returns {Post[]} */
function exchangePosts(e, width, s, id) {
  const queued = e.status === "draft";
  // An agent's own comment has no question: the thread starts with its post.
  if (!e.q && e.status === "done") return [post({ id: `${id}-agent`, who: "agent", name: agentName(e.to, s.names), at: e.at, text: e.a, tone: "body", queued: false }, width, s.expanded)];
  const you = post({ id: `${id}-you`, who: "you", name: "You", at: e.at, text: e.q, tone: "body", queued }, width, s.expanded);
  if (e.status === "done") return [you, post({ id: `${id}-agent`, who: "agent", name: agentName(e.to, s.names), at: null, text: e.a, tone: "body", queued: false }, width, s.expanded)];
  if (e.status === "error") return [you, post({ id: `${id}-agent`, who: "agent", name: agentName(e.to, s.names), at: null, text: e.a, tone: "error", queued: false }, width, true)];
  const note = `Not sent: ${e.a} Send all tries again.`;
  if (queued && e.a) return [{ ...you, text: `${e.q}\n\n${note}`, rows: [...you.rows, { kind: "gap", h: MD.blockGap }, ...markdownRows(note, width)], tone: "error" }];
  return [you];
}

/** What the card's faux input reads, which says what a click on the card is for. @param {Thread} t */
const footOf = (t) => (isDraft(t) ? "Edit or delete the queued comment…" : waiting(t) ? "Waiting for an answer…" : "Reply…");

/** The card for an open thread, or a one-line marker for a resolved or collapsed one. @param {Thread} t @param {number} cardW @param {CardState} s @returns {Card | { marker: string }} */
export function threadCard(t, cardW, s) {
  if (t.resolved || s.collapsed) return { marker: markerText(t) };
  const head = s.outdated ? `${headLabel(t.anchor)}, no longer in this diff` : headLabel(t.anchor);
  const posts = t.exchanges.flatMap((e) => exchangePosts(e, textWidth(cardW), s, `${t.id}-${e.at}`));
  const chip = threadChip(t, s.names);
  return { head, chip, posts, foot: footOf(t), resolvable: chip.tone !== "queued" && chip.tone !== "waiting", editor: s.write ?? null };
}

/** The first line of a thread's first comment, as plain text. @param {Thread} t */
export const firstLine = (t) => plainText(parseBlocks(t.exchanges[0].q || t.exchanges[0].a)[0]?.lines[0] ?? "");

/** How many answers a thread has had. @param {Thread} t */
export const replyCount = (t) => t.exchanges.filter((e) => e.status === "done").length;

/** @param {Thread} t */
function markerText(t) {
  const first = firstLine(t), answers = replyCount(t);
  if (t.resolved) return `Resolved · ${headLabel(t.anchor)} · ${first}`;
  return `${headLabel(t.anchor)} · ${answers} repl${answers === 1 ? "y" : "ies"} · ${first}`;
}

/** The px a post's text box takes: its counted rows, which wrap as the selectable text view wraps in the same width. @param {Post} p */
export const textHeight = (p) => rowsHeight(p.rows);

/** @param {Post} p */
export const postHeight = (p) => 2 * PX.pad + PX.meta + PX.gap + textHeight(p) + (p.queued ? PX.note : 0) + (p.more ? PX.line : 0);

/** A card's full height in the list, margins included. @param {Card | { marker: string }} c */
export function cardHeight(c) {
  const inner = "marker" in c ? PX.marker : PX.head + c.posts.reduce((h, p) => h + postHeight(p), 0) + footHeight(c) + (c.resolvable && !c.editor ? PX.act : 0);
  return 2 * PX.margin + PX.border + inner;
}

/** The height of an open card's header item in the list: its top margin, top border and header row. The posts, reply box and Resolve row under it are items of their own. */
export const HEAD_H = PX.margin + PX.border / 2 + PX.head;

/** "just now", "5m ago", "3h ago" or "2d ago". @param {number} at @param {number} now */
export function ago(at, now) {
  const m = Math.floor((now - at) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  return m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`;
}
