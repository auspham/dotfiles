// What the comment bar and the inline cards do: open the bar on a thread or new lines, queue what is typed, act on a thread, and send the queue.

import { makeAnchor, toUnified } from "./comment_anchor.js";
import { blockClick } from "./comment_layout.js";
import { actionAt, PX } from "./comment_card.js";
import { lastOf, isDraft } from "./comment_threads.js";
import { inlineMode, writeMode } from "./comment_bar.js";
import { copyText, copyHit } from "./copy_lines.js";

/** editing: the thread's queued comment is in the input, through Edit. */
/** @typedef {{ mode: "new", anchor: import("./comment_anchor.js").Anchor } | { mode: "thread", id: string, editing?: boolean }} Composer */

/** Fills the input and records whether it holds text. set_value fires no change event, and a stale record would stop typing from redrawing the bar's Queue or Send all button. @param {any} host @param {string} text */
function setInput(host, text) { host.commentInput.set_value(text); host.hasComment = Boolean(text.trim()); }

/** Opens the bar for a new comment on the selected lines. @param {any} host the Changes view @param {any} cx */
export function openComposer(host, cx) {
  if (!host.sel || !host.open) return;
  const lo = Math.min(host.sel.from, host.sel.to), hi = Math.max(host.sel.from, host.sel.to);
  const span = host.mode === "split" ? toUnified(host.split, host.rows, lo, hi) : { from: lo, to: hi };
  const anchor = span ? makeAnchor(host.rows, span.from, span.to) : null;
  if (!anchor) return;
  host.composer = { mode: "new", anchor };
  setInput(host, ""); host.commentInput.focus(); cx.notify();
}

/** Copies the picked lines' code to the clipboard. @param {any} host the Changes view @param {any} cx */
export function copySelection(host, cx) {
  if (!host.sel) return;
  cx.write_to_clipboard(copyText(host.rowsNow(), host.sel, host.mode === "split"));
}

/** @param {any} host @param {any} cx */
export function closeComposer(host, cx) { host.composer = null; setInput(host, ""); host.handle.focus(); cx.notify(); }

/** Whether picking a diff line closes the open composer: an inline reply with nothing typed would otherwise keep the new selection from showing its Comment row. @param {Composer | null} composer @param {string} text what the input holds */
export const pickClosesComposer = (composer, text) => composer?.mode === "thread" && !text.trim();

/** A click on an inline block: the Comment row opens the bar, a card's header or collapsed marker folds or unfolds the thread and leaves the bar as it is, its Resolve row resolves it as the bar's Resolve does, its reply box starts writing in the card (rewriting a queued comment), its editor's action row queues, deletes or resolves, and the posts open the thread. A click while the card already writes keeps what is typed. True when the key was a block's. @param {any} host @param {string} key @param {any} cx @param {boolean} [secondary] a right-click, which opens the thread rather than resolving it */
export function clickBlock(host, key, cx, secondary = false) {
  const hit = blockClick(key);
  if (!hit) return false;
  if (hit.op === "add") {
    const x = host.pressX, onCopy = typeof x === "number" && copyHit(x - PX.left, host.commentCache?.cardW ?? 0);
    host.pressX = null;
    if (onCopy) copySelection(host, cx); else openComposer(host, cx);
    return true;
  }
  if (hit.op === "fold") { host.comments.toggle(hit.id); cx.notify(); return true; }
  if (hit.op === "resolve" && !secondary) { act(host, "resolve", hit.id, cx); return true; }
  if (hit.op === "actions") { if (!secondary) clickActions(host, hit.id, cx); return true; }
  const thread = host.comments.find(hit.id) ?? null, folded = host.comments.collapsed.has(hit.id);
  if (host.composer?.mode === "thread" && host.composer.id === hit.id && inlineMode(host.composer, thread, folded)) return true;
  if (hit.op === "write" && !secondary && thread && isDraft(thread)) { editQueued(host, thread, cx); return true; }
  host.composer = { mode: "thread", id: hit.id };
  setInput(host, "");
  if (writeMode(host.composer, thread)) host.commentInput.focus();
  cx.notify();
  return true;
}

/** A press on the editor's action row: the list reports only the row, so the button is the one under the x the diff's wrapper stored on the press. A press between buttons, or with no x, does nothing. @param {any} host @param {string} id @param {any} cx */
function clickActions(host, id, cx) {
  const cache = host.commentCache, x = host.pressX;
  const row = cache?.items.find((it) => "block" in it && it.block.thread?.id === id && it.block.part === "actions")?.block;
  host.pressX = null;
  const op = row && typeof x === "number" ? actionAt(x - PX.left, cache.cardW, Boolean(row.card?.resolvable)) : null;
  if (op === "queue") submitComposer(host, cx);
  else if (op === "remove") act(host, "delete", id, cx);
  else if (op === "resolve") act(host, "resolve", id, cx);
}

/** Puts the thread's queued comment in the input to rewrite it. @param {any} host @param {any} thread @param {any} cx */
export function editQueued(host, thread, cx) {
  host.composer = { mode: "thread", id: thread.id, editing: true };
  setInput(host, lastOf(thread).q); host.commentInput.focus(); cx.notify();
}

/** Queues what the bar holds: a new thread, a reply, or the thread's rewritten queued comment. @param {any} host @param {any} cx */
export function submitComposer(host, cx) {
  const text = host.commentInput.value().trim(), c = host.composer, mode = writeMode(c, barThread(host));
  if (!text || !mode || !host.root || !host.open) return;
  const where = { root: host.root, path: host.open };
  if (c.mode === "new") host.comments.add({ ...where, anchor: c.anchor, text });
  else host.comments.act(mode, { ...where, id: c.id, text });
  host.sel = null; host.publishComments();
  closeComposer(host, cx);
}

/** Acts on a thread and closes the bar, unless the bar holds another thread or a new comment, as when a card's Resolve row is clicked: then what is typed there stays. @param {any} host @param {string} op @param {string} id @param {any} cx */
export function act(host, op, id, cx) {
  if (op === "collapse") host.comments.toggle(id);
  else host.comments.act(op, { root: host.root, path: host.open, id });
  host.publishComments();
  if (host.composer && !(host.composer.mode === "thread" && host.composer.id === id)) cx.notify();
  else closeComposer(host, cx);
}

/** Sends every draft as one batch; from the review pane, through the side panel. @param {any} host @param {any} cx */
export function sendDrafts(host, cx) {
  if (!host.root) return null;
  // Drafts outlive a reload, so the panel sends them with no file open; only the pane's request names one.
  const batch = host.comments.send({ root: host.root, path: host.open ?? "" }, host.sendDrafts, cx);
  host.publishComments(); cx.notify();
  return batch;
}

/** The open thread, or null for a new comment or a closed bar. @param {any} host */
export const barThread = (host) => (host.composer?.mode === "thread" ? host.comments.find(host.composer.id) ?? null : null);
