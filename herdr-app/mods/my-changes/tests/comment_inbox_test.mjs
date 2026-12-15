import assert from "node:assert/strict";
import { parseInbox, freshComments, agentThread, authorOf, inboxPath } from "../comment_inbox.js";
import { isDraft, waiting, addReply, newThread } from "../comment_threads.js";
import { firstLine, threadCard } from "../comment_card.js";
import { threadChip } from "../comment_status.js";
import { draftsOf } from "../comment_batch.js";

const anchor = { lines: [{ side: "new", n: 3, text: "let x = 2" }], before: [], after: [] };
const entry = { id: "cabc123", root: "/w/a", path: "src/a.js", anchor, text: "This leaks.", from: "t71", at: 1700000000000 };
const line = (e) => JSON.stringify(e);

assert.equal(inboxPath("/s"), "/s/herdr-review/comments.jsonl", "the inbox sits beside the replies");
assert.deepEqual(parseInbox(`${line(entry)}\n`), [entry], "reads a well-formed comment");
const bad = [{ ...entry, id: "bad id" }, { ...entry, text: "  " }, { ...entry, from: "" }, { ...entry, anchor: { lines: [] } }, { ...entry, root: "" }];
assert.deepEqual(parseInbox(`nope\n{"id":\n${bad.map(line).join("\n")}\n${line(entry)}`), [entry], "drops malformed and partial lines");

const other = { ...entry, id: "cother1", root: "/w/b" };
assert.deepEqual(freshComments([entry, other], "/w/a", []).map((e) => e.id), ["cabc123"], "takes only the comments for the open folder");
assert.deepEqual(freshComments([entry], "/w/a", ["cabc123"]), [], "a comment already imported does not come back");
assert.equal(freshComments([entry, entry], "/w/a", []).length, 1, "a repeated line imports once");

const t = agentThread(entry, "coordinator");
assert.deepEqual(t.exchanges, [{ q: "", a: "This leaks.", status: "done", to: { address: "t71", name: "coordinator" }, at: 1700000000000 }], "an agent's comment is an answered exchange with no question");
assert.deepEqual(authorOf(t), { address: "t71", name: "coordinator" }, "knows which agent wrote a thread");
const mine = newThread({ id: "cmine01", path: "a", anchor, q: "Why?", now: 1 });
assert.equal(authorOf(mine), null, "a thread the user started has no author agent");

assert.ok(!isDraft(t) && !waiting(t), "an agent's comment is neither a draft nor waiting");
assert.deepEqual(draftsOf([t]), [], "an agent's comment is not sent with the batch");
assert.equal(threadChip(t).tone, "answered", "an agent's comment shows as answered");
assert.equal(firstLine(t), "This leaks.", "the list row quotes the agent's text when there is no question");
const replied = addReply([t], t.id, "Fixed?", 9)[0];
assert.ok(isDraft(replied) && authorOf(replied)?.address === "t71", "the user's reply is a draft in the agent's thread");

const card = threadCard(t, 400, { collapsed: false, expanded: false, names: {}, outdated: false });
assert.deepEqual(card.posts.map((p) => p.who), ["agent"], "the card starts with the agent's post, not an empty You post");
assert.equal(card.posts[0].at, 1700000000000, "the agent's post shows when the comment was left");
console.log("comment_inbox: all checks passed");
