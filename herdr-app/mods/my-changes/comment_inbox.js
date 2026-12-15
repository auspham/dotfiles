// Comments agents leave unasked with `hreview comment`, one JSON line each, and the threads they become. Pure: no herdr imports, so node can test it.

import { parseAnchor } from "./comment_anchor.js";

/** @typedef {import("./comment_threads.js").Thread} Thread */
/** @typedef {import("./comment_threads.js").Agent} Agent */
/** @typedef {{ id: string, root: string, path: string, anchor: import("./comment_anchor.js").Anchor, text: string, from: string, at: number }} Entry */

const ID = /^[a-z0-9]{4,16}$/;

/** The file hreview appends to, beside the replies. @param {string} stateHome */
export const inboxPath = (stateHome) => `${stateHome}/herdr-review/comments.jsonl`;

/** @param {any} v @returns {Entry | null} */
function parseEntry(v) {
  const text = typeof v?.text === "string" ? v.text.trim() : "", anchor = parseAnchor(v?.anchor);
  const ok = typeof v?.id === "string" && ID.test(v.id) && typeof v.root === "string" && v.root && typeof v.path === "string" && v.path
    && typeof v.from === "string" && v.from && Number.isFinite(v.at) && text && anchor;
  return ok ? { id: v.id, root: v.root, path: v.path, anchor, text, from: v.from, at: v.at } : null;
}

/** Each well-formed line of the inbox; anything else (a partial write, a foreign line) is skipped. @param {string} text @returns {Entry[]} */
export function parseInbox(text) {
  const out = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    let v = null;
    try { v = JSON.parse(line); } catch { continue; }
    const entry = parseEntry(v);
    if (entry) out.push(entry);
  }
  return out;
}

/** The comments for `root` whose ids were not imported before, the first of each id. @param {Entry[]} entries @param {string} root @param {string[]} imported */
export function freshComments(entries, root, imported) {
  const seen = new Set(imported);
  return entries.filter((e) => e.root === root && !seen.has(e.id) && seen.add(e.id));
}

/** A thread that starts with the agent's comment: its first exchange has no question, and the user's replies go to `to`. @param {Entry} e @param {string} name @returns {Thread} */
export const agentThread = (e, name) => ({
  id: e.id, path: e.path, anchor: e.anchor, at: e.at, resolved: false, session: null, heard: 0,
  exchanges: [{ q: "", a: e.text, status: "done", to: { address: e.from, name }, at: e.at }],
});

/** The agent that wrote the thread's first comment, or null for a thread the user started. @param {Thread} t @returns {Agent | null} */
export const authorOf = (t) => (t.exchanges[0].q === "" ? t.exchanges[0].to : null);
