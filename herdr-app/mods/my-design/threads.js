// Comment threads as claude/skills/herdr-coordinator/SKILL.md "Design sessions" sets them: one thread per element, in its customData.thread, with the pins and card that show it and the line that pings the coordinator. Pure: no herdr imports, so node and hdesign can use it.

import { newId } from "./build.js";
import { boundText } from "./edit.js";
import { elementBounds } from "./bounds.js";
import { toScreen } from "./view.js";

/** @typedef {{ by: "user" | "coordinator", text: string, at: number | null }} Post */
/** @typedef {{ id: string, resolved: boolean, posts: Post[] }} Thread */
/** @typedef {{ label: string, tone: "waiting" | "answered" | "resolved" }} Chip */

// A card sits this far from its element and from the pane's edges.
const CARD_GAP = 16;
const SUBJECT_CHARS = 60;

const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const find = (elements, id) => elements.find((el) => el.id === id) ?? null;
const isPost = (p) => isObject(p) && (p.by === "user" || p.by === "coordinator") && typeof p.text === "string";

/** An element's thread, its posts checked as they may be written by hand, or null when it has none. @returns {Thread | null} */
export function threadOf(el) {
  const thread = isObject(el?.customData) ? el.customData.thread : null;
  if (!isObject(thread) || !Array.isArray(thread.posts)) return null;
  const posts = thread.posts.filter(isPost).map((p) => ({ by: p.by, text: p.text, at: Number.isFinite(p.at) ? p.at : null }));
  return { id: typeof thread.id === "string" ? thread.id : "", resolved: thread.resolved === true, posts };
}

/** True when the element has a thread with posts that is not resolved: the ones that show a pin. */
export const isOpen = (el) => {
  const thread = threadOf(el);
  return thread !== null && !thread.resolved && thread.posts.length > 0;
};

const withThread = (el, thread) => ({ ...el, customData: { ...(isObject(el.customData) ? el.customData : {}), thread } });

/** The element with a post added at the end of its thread, which starts the thread when it has none and reopens it when resolved. @param {Post} post */
export function withPost(el, post) {
  const thread = threadOf(el);
  return withThread(el, { id: thread?.id || newId(), resolved: false, posts: [...(thread?.posts ?? []), post] });
}

/** The element with its thread resolved, or null when it has none to resolve. */
export function withResolved(el) {
  const thread = threadOf(el);
  return thread ? withThread(el, { ...thread, resolved: true }) : null;
}

/** customData without a thread, for a copy: it never pinged, so it is no one's question. Undefined when nothing else is left. */
export function withoutThread(customData) {
  if (!isObject(customData)) return customData;
  const { thread: _thread, ...rest } = customData;
  return Object.keys(rest).length ? rest : undefined;
}

/** The chip a card shows: Resolved, else whose turn it is from the newest post. @param {Thread} thread @returns {Chip} */
export function threadChip(thread) {
  if (thread.resolved) return { label: "Resolved", tone: "resolved" };
  return thread.posts.at(-1)?.by === "coordinator" ? { label: "Answered", tone: "answered" } : { label: "Waiting", tone: "waiting" };
}

/** A pin for every element with an open thread: at its top right corner in pane px, with its post count. @param {import("./view.js").View} view @returns {{ id: string, x: number, y: number, count: number }[]} */
export function pinsFor(elements, view) {
  return elements.filter(isOpen).map((el) => {
    const b = elementBounds(el);
    const at = toScreen(view, { x: b.x + b.width, y: b.y });
    return { id: el.id, x: at.x, y: at.y, count: threadOf(el).posts.length };
  });
}

/** An element's box in pane px. @param {import("./view.js").View} view */
export function screenBox(el, view) {
  const b = elementBounds(el);
  const at = toScreen(view, b);
  return { x: at.x, y: at.y, width: b.width * view.zoom, height: b.height * view.zoom };
}

/**
 * Where a card's top left goes: right of the element's box, else left of it when there is no room, level with its top, and always inside the pane.
 * @param {{ x: number, y: number, width: number, height: number }} box the element in pane px @param {{ width: number, height: number }} pane @param {{ width: number, height: number }} card
 */
export function cardSpot(box, pane, card) {
  const right = box.x + box.width + CARD_GAP;
  const x = right + card.width <= pane.width - CARD_GAP ? right : box.x - CARD_GAP - card.width;
  const inside = (v, room) => Math.max(CARD_GAP, Math.min(v, room - CARD_GAP));
  return { x: inside(x, pane.width - card.width), y: inside(box.y, pane.height - card.height) };
}

// hc send turns every newline into Enter, so the ping carries none.
const oneLine = (text) => text.replace(/\s*[\r\n]+\s*/g, " ").trim();

/** What a thread is on, as the ping and the card name it: the element's text, label or frame name on one line, else its type; null when it is gone. */
export function subjectOf(elements, id) {
  const el = find(elements, id);
  if (!el) return null;
  const label = el.type === "text" ? el : boundText(elements, el);
  const words = label ? label.originalText ?? label.text : el.name;
  const line = typeof words === "string" ? oneLine(words) : "";
  if (!line) return el.type;
  return line.length > SUBJECT_CHARS ? `${line.slice(0, SUBJECT_CHARS - 3)}...` : line;
}

/** The one line typed into the coordinator's terminal for a new post on an element. @param {string} path the drawing */
export function pingLine(elements, id, text, path) {
  // Quoted only when the shell would split or expand it; JSON's quoting also turns a newline into \n.
  const file = /^[\w./-]+$/.test(path) ? path : JSON.stringify(path);
  return `[Design comment ${id}] ${subjectOf(elements, id) ?? id}: ${oneLine(text)}. File: ${file}. Answer with hdesign answer ${file} ${id} "<answer>".`;
}

/** The terminal of the coordinator with this drawing open: the one whose design label is the file, or null. @param {{ address: string, labels?: Record<string, string> }[]} terms */
export const coordinatorFor = (terms, path) => terms.find((t) => t.labels?.design === path)?.address ?? null;
