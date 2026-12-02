// What the comment card does (card.js draws it): opening and closing it, Send and Resolve. One card is open at a time, on the element `pane.card.id`; while it is, the pane's keys belong to its reply box.

import { TextareaState } from "gpui-base";
import { withPost, withResolved } from "./threads.js";
import { pingCoordinator } from "./ping.js";

/** The reply box's state, made once in init. Plain Enter is a new line; Cmd or Ctrl+Enter sends. @param {import("./main.js").default} pane */
export function newReplyBox(pane) {
  const reply = TextareaState.new({ placeholder: "Ask about this. Cmd+Enter sends" });
  reply.set_auto_grow(2, 6);
  // A reply box in use is what Copy copies from, not an older post selection.
  reply.on("focus", () => { pane.postSelection = null; });
  reply.on("submit", (e, cx) => { if (e?.secondary) sendReply(pane, cx); });
  return reply;
}

/** Opens an element's card with an empty reply box that has the keyboard. Nothing is written until the first Send. */
export function openCard(pane, id, cx) {
  pane.card = { id };
  pane.postSelection = null;
  pane.reply.set_value("");
  pane.reply.focus();
  cx.notify();
}

export function closeCard(pane, cx) {
  if (!pane.card) return;
  pane.card = null;
  pane.postSelection = null;
  pane.focus.focus();
  cx.notify();
}

/** A press on a pin: opens its card, or closes it when it is the one open. */
export function toggleCard(pane, id, cx) {
  if (pane.card?.id === id) closeCard(pane, cx);
  else openCard(pane, id, cx);
}

/** The pane's keys while a card is open: Esc closes it, and every other key is left to the reply box. False when the card's element is gone, which closes the card and leaves the key to the pane. */
export function cardKey(pane, e, cx) {
  if (!cardElement(pane)) {
    closeCard(pane, cx);
    return false;
  }
  if (e.key === "escape") closeCard(pane, cx);
  return true;
}

const cardElement = (pane) => (pane.card && pane.scene ? pane.scene.raw.find((el) => el.id === pane.card.id) ?? null : null);

/** Adds what was typed to the thread as the user's post, in one write, then pings the coordinator (ping.js). */
export function sendReply(pane, cx) {
  const el = cardElement(pane);
  const text = pane.reply.value().trim();
  if (!el || !text) return;
  const post = { by: "user", text, at: Date.now() };
  const written = pane.doc.edit([withPost(el, post)], cx);
  pane.reply.set_value("");
  cx.spawn(async (cx) => pingCoordinator(pane, written, { id: el.id, post }, cx));
  cx.notify();
}

/** Resolves the card's thread, which hides its pin, and closes the card. Undoable as any edit. */
export function resolveCard(pane, cx) {
  const el = cardElement(pane);
  const change = el ? withResolved(el) : null;
  if (change) pane.doc.edit([change], cx);
  closeCard(pane, cx);
}
