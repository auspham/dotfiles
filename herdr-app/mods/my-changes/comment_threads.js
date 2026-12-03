// Comment threads on diff lines and the changes made to them. Every change returns a new list. Pure: no herdr imports, so node can test it.

import { parseAnchor, follow } from "./comment_anchor.js";

/** @typedef {import("./comment_anchor.js").Anchor} Anchor */
/** draft: saved, not sent until the user clicks Send; held: waiting for a blocked agent; sent: typed to the agent, awaiting hreview; pending: asked of claude -p. */
/** @typedef {"draft" | "held" | "sent" | "pending" | "done" | "error"} Status */
/** @typedef {{ address: string, name: string }} Agent */
/** @typedef {{ q: string, a: string, status: Status, to: Agent | null, at: number }} Exchange */
/** heard: how many hreview lines for this thread were already read, so reading the file again adds nothing twice. */
/** @typedef {{ id: string, path: string, anchor: Anchor, at: number, resolved: boolean, session: string | null, heard: number, exchanges: Exchange[] }} Thread */

export const STATUSES = ["draft", "held", "sent", "pending", "done", "error"];
export const MAX_THREADS = 500;
const ID = /^[a-z0-9]{4,16}$/;

/** A short thread id the agent can type back to hreview. @param {() => number} random */
export const threadId = (random = Math.random) => `c${Math.floor(random() * 36 ** 6).toString(36).padStart(6, "0")}`;

/** @param {string} q @param {number} now @returns {Exchange} */
const exchange = (q, now) => ({ q, a: "", status: "draft", to: null, at: now });

/** A new thread with its first comment. @param {{ id: string, path: string, anchor: Anchor, q: string, now: number }} spec @returns {Thread} */
export const newThread = ({ id, path, anchor, q, now }) => ({ id, path, anchor, at: now, resolved: false, session: null, heard: 0, exchanges: [exchange(q, now)] });

/** @param {Thread[]} threads @param {string} id @param {(t: Thread) => Thread} change */
const edit = (threads, id, change) => threads.map((t) => (t.id === id ? change(t) : t));

/** Adds a follow-up comment to a thread, which reopens it. @param {Thread[]} threads @param {string} id @param {string} q @param {number} now */
export const addReply = (threads, id, q, now) => edit(threads, id, (t) => ({ ...t, resolved: false, exchanges: [...t.exchanges, exchange(q, now)] }));

/** Changes a thread's newest exchange. @param {Thread[]} threads @param {string} id @param {Partial<Exchange>} patch */
export const patchLast = (threads, id, patch) => edit(threads, id, (t) => ({ ...t, exchanges: [...t.exchanges.slice(0, -1), { ...t.exchanges[t.exchanges.length - 1], ...patch }] }));

/** Changes the newest exchange of every thread in `ids`. @param {Thread[]} threads @param {string[]} ids @param {Partial<Exchange>} patch */
export const patchMany = (threads, ids, patch) => ids.reduce((ts, id) => patchLast(ts, id, patch), threads);

/** Rewrites a thread's unsent comment; a sent one is left alone. @param {Thread[]} threads @param {string} id @param {string} q */
export const editDraft = (threads, id, q) => edit(threads, id, (t) => (isDraft(t) ? patchLast([t], id, { q })[0] : t));

/** Drops a thread's unsent comment, and the thread with it when that was its only comment. @param {Thread[]} threads @param {string} id */
export function discardDraft(threads, id) {
  const t = threads.find((x) => x.id === id);
  if (!t || !isDraft(t)) return threads;
  return t.exchanges.length === 1 ? removeThread(threads, id) : edit(threads, id, (x) => ({ ...x, exchanges: x.exchanges.slice(0, -1) }));
}

/** @param {Thread[]} threads @param {string} id @param {boolean} resolved */
export const setResolved = (threads, id, resolved) => edit(threads, id, (t) => ({ ...t, resolved }));

/** @param {Thread[]} threads @param {string} id @param {string | null} session */
export const setSession = (threads, id, session) => edit(threads, id, (t) => ({ ...t, session }));

/** @param {Thread[]} threads @param {string} id */
export const removeThread = (threads, id) => threads.filter((t) => t.id !== id);

/** The threads of `path` renumbered to where their lines are in `rows`; the same list when none moved. @param {Thread[]} threads @param {string} path @param {any[]} rows */
export function followRows(threads, path, rows) {
  const next = threads.map((t) => {
    const anchor = t.path === path ? follow(t.anchor, rows) : t.anchor;
    return anchor === t.anchor || JSON.stringify(anchor) === JSON.stringify(t.anchor) ? t : { ...t, anchor };
  });
  return next.every((t, i) => t === threads[i]) ? threads : next;
}

/** @param {Thread} t */
export const lastOf = (t) => t.exchanges[t.exchanges.length - 1];

/** Whether the thread's newest comment is an unsent draft. @param {Thread} t */
export const isDraft = (t) => lastOf(t).status === "draft";

/** Whether the thread still waits on an answer. @param {Thread} t */
export const waiting = (t) => ["held", "sent", "pending"].includes(lastOf(t).status);

/** After a reload no task is left to finish a claude -p call or a held delivery. A cut-off answer ends as an error; a held comment was never typed, so it goes back to a draft to send again. A message already sent may still get its hreview reply. @param {Thread[]} threads */
export function settleAfterReload(threads) {
  const settle = {
    pending: { status: "error", a: "Interrupted: the panel reloaded before the answer arrived." },
    held: { status: "draft", to: null, a: "Not sent: the panel reloaded while the agent was busy." },
  };
  return threads.map((t) => (settle[lastOf(t).status] ? patchLast([t], t.id, settle[lastOf(t).status])[0] : t));
}

const isText = (v, max) => typeof v === "string" && v.length <= max;
const isAgent = (v) => v === null || (Boolean(v) && isText(v.address, 64) && v.address.length > 0 && isText(v.name, 200));

/** @param {any} e @returns {Exchange | null} */
function parseExchange(e) {
  if (!e || typeof e !== "object" || !isText(e.q, 20000) || !isText(e.a, 200000) || !STATUSES.includes(e.status)) return null;
  if (!isAgent(e.to ?? null) || !Number.isFinite(e.at)) return null;
  return { q: e.q, a: e.a, status: e.status, to: e.to ? { address: e.to.address, name: e.to.name } : null, at: e.at };
}

/** @param {any} t @returns {Thread | null} */
function parseThread(t) {
  if (!t || typeof t !== "object" || typeof t.id !== "string" || !ID.test(t.id) || !isText(t.path, 1024) || !t.path) return null;
  const anchor = parseAnchor(t.anchor), list = Array.isArray(t.exchanges) ? t.exchanges.slice(0, 200).map(parseExchange) : [];
  if (!anchor || !list.length || list.includes(null) || !Number.isFinite(t.at) || typeof t.resolved !== "boolean") return null;
  const session = typeof t.session === "string" && t.session ? t.session : null, heard = Number.isInteger(t.heard) && t.heard >= 0 ? t.heard : 0;
  return { id: t.id, path: t.path, anchor, at: t.at, resolved: t.resolved, session, heard, exchanges: /** @type {Exchange[]} */ (list) };
}

/** Threads read back from localStorage or shared state: bad entries are dropped, since stored values may be old or foreign. @param {unknown} raw @returns {Thread[]} */
export function parseThreads(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set(), out = [];
  for (const t of raw.slice(0, MAX_THREADS).map(parseThread)) if (t && !seen.has(t.id)) { seen.add(t.id); out.push(t); }
  return out;
}

/** The storage key for a folder's threads. Every range shares it, so a thread shows wherever its file does and re-anchors by its text. @param {string} root */
export const storeKey = (root) => `comments:${root}`;

/** The per-range keys threads were stored under before. @param {string} root */
const legacyKeys = (root) => ["work", "commit", "branch"].map((range) => `comments:${root}:${range}`);

/** The copy with the later last exchange; on a tie the first one read. @param {Thread} a @param {Thread} b */
const newer = (a, b) => (lastOf(b).at > lastOf(a).at ? b : a);

/** A folder's threads read through `read`. When the folder has no key yet, the legacy per-range threads merge into it, once: `write` is what to store under the folder key, and `drop` the legacy keys to remove after that write lands. @param {(key: string) => unknown} read @param {string} root @returns {{ threads: Thread[], write: Thread[] | null, drop: string[] }} */
export function loadThreads(read, root) {
  const stored = read(storeKey(root));
  if (stored !== null) return { threads: parseThreads(stored), write: null, drop: [] };
  const drop = legacyKeys(root), byId = new Map();
  for (const t of drop.flatMap((key) => parseThreads(read(key)))) byId.set(t.id, byId.has(t.id) ? newer(byId.get(t.id), t) : t);
  const threads = [...byId.values()].slice(0, MAX_THREADS);
  return { threads, write: threads, drop };
}
