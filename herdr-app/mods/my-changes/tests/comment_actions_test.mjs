import assert from "node:assert/strict";
import { clickBlock, pickClosesComposer } from "../comment_actions.js";
import { threadBlocks } from "../comment_layout.js";
import { threadCard, actionRects, PX } from "../comment_card.js";
import { newThread, patchLast } from "../comment_threads.js";

const anchor = { lines: [{ side: "new", n: 3, text: "let x = 2" }], before: [], after: [] };
const queued = newThread({ id: "cabc123", path: "a.js", anchor, q: "Why is this two?", now: 1 });
const answered = patchLast([queued], queued.id, { status: "done", a: "Because." })[0];
const keys = Object.fromEntries(threadBlocks(answered, threadCard(answered, 600, { collapsed: false, outdated: false, expanded: false, names: {} }), 3).map((b) => [b.part, `unified${b.key}`]));

/** A Changes view with only what clickBlock reaches, recording what it was asked to do. @param {any} composer */
function fakeHost(composer = null) {
  const calls = [];
  const input = { value: "", set_value(v) { input.value = v; }, focus() { calls.push("focus input"); } };
  const host = {
    root: "/repo", open: "a.js", composer, commentInput: input, hasComment: false,
    handle: { focus() { calls.push("focus view"); } },
    comments: { collapsed: new Set(), find: (id) => (id === answered.id ? answered : null), act: (op, spec) => calls.push(`${op} ${spec.id}`), toggle: (id) => calls.push(`toggle ${id}`) },
    publishComments() {},
  };
  return { host, calls };
}
const cx = { notify() {} };

let { host, calls } = fakeHost();
assert.equal(clickBlock(host, keys.resolve, cx), true, "the Resolve row is a block's key");
assert.deepEqual([calls.includes(`resolve ${answered.id}`), host.composer], [true, null], "a click on the Resolve row resolves the thread without opening the bar");

({ host, calls } = fakeHost());
clickBlock(host, keys.resolve, cx, true);
assert.deepEqual([calls.some((c) => c.startsWith("resolve")), host.composer], [false, { mode: "thread", id: answered.id }], "a right-click on the Resolve row opens the thread instead of resolving it");

({ host, calls } = fakeHost());
clickBlock(host, keys.foot, cx);
assert.deepEqual([host.composer, calls], [{ mode: "thread", id: answered.id }, ["focus input"]], "a click on the reply box opens the reply in the card with its input focused");

({ host, calls } = fakeHost({ mode: "thread", id: answered.id }));
host.commentInput.value = "half a reply";
clickBlock(host, keys.foot, cx);
clickBlock(host, keys.body, cx);
assert.deepEqual([host.commentInput.value, calls], ["half a reply", []], "a click inside the card while it writes keeps what is typed");

({ host, calls } = fakeHost({ mode: "thread", id: queued.id }));
host.comments.find = () => queued;
clickBlock(host, `unifiedcm-${queued.id}-f`, cx);
assert.deepEqual([host.composer, host.commentInput.value], [{ mode: "thread", id: queued.id, editing: true }, "Why is this two?"], "a click on a queued comment's box opens it for rewriting in the card");

({ host, calls } = fakeHost());
clickBlock(host, keys.head, cx);
assert.deepEqual([host.composer, calls], [null, [`toggle ${answered.id}`]], "a click on the header still folds the thread and leaves the bar shut");

const typing = { mode: "new", anchor };
({ host, calls } = fakeHost(typing));
host.commentInput.value = "half a comment";
clickBlock(host, keys.resolve, cx);
assert.deepEqual([host.composer, host.commentInput.value], [typing, "half a comment"], "resolving a card keeps a comment typed in the bar for other lines");

({ host, calls } = fakeHost({ mode: "thread", id: answered.id }));
clickBlock(host, keys.resolve, cx);
assert.equal(host.composer, null, "resolving the thread the bar is on closes the bar, as the bar's Resolve does");

const editing = { ...queued };
const editCard = threadCard(answered, 600, { collapsed: false, outdated: false, expanded: false, names: {}, write: { mode: "reply", rows: 2 } });
const actionKey = `unified${threadBlocks(answered, editCard, 3).find((b) => b.part === "actions").key}`;
const rowHost = (pressX) => {
  const made = fakeHost({ mode: "thread", id: answered.id });
  made.host.pressX = pressX;
  made.host.commentCache = { cardW: 600, items: threadBlocks(answered, editCard, 3).map((block) => ({ block })) };
  made.host.commentInput.value = "my reply";
  return made;
};
const [del, res, que] = actionRects(600, true), at = (r) => PX.left + r.x + 2;
({ host, calls } = rowHost(at(del)));
clickBlock(host, actionKey, cx);
assert.deepEqual(calls.slice(0, 1), [`delete ${answered.id}`], "a press on the Delete button deletes the thread");
({ host, calls } = rowHost(at(res)));
clickBlock(host, actionKey, cx);
assert.deepEqual(calls.slice(0, 1), [`resolve ${answered.id}`], "a press on the Resolve button resolves the thread");
({ host, calls } = rowHost(at(que)));
host.commentInput.value = () => "my reply";
clickBlock(host, actionKey, cx);
assert.deepEqual(calls.slice(0, 1), [`reply ${answered.id}`], "a press on the primary button queues the reply");
for (const x of [undefined, null, PX.left + del.x + del.w + 1, 0]) {
  ({ host, calls } = rowHost(x));
  clickBlock(host, actionKey, cx);
  assert.deepEqual([calls, host.commentInput.value], [[], "my reply"], `a press at ${x} that is on no button does nothing`);
}

assert.equal(pickClosesComposer({ mode: "thread", id: "c1" }, ""), true, "picking a line closes an empty inline reply so the Comment row can show");
assert.equal(pickClosesComposer({ mode: "thread", id: "c1" }, "  \n"), true, "blank text counts as empty");
assert.equal(pickClosesComposer({ mode: "thread", id: "c1" }, "half a reply"), false, "picking a line keeps an inline reply that has typed text");
assert.equal(pickClosesComposer({ mode: "new", anchor }, ""), false, "picking a line leaves a new comment's bar alone");
assert.equal(pickClosesComposer(null, ""), false, "picking a line with no composer has nothing to close");

console.log("my-changes comment actions: all checks passed");
