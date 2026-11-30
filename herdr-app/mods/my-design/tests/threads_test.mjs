import assert from "node:assert/strict";
import { threadOf, isOpen, withPost, withResolved, withoutThread, threadChip, pinsFor, screenBox, cardSpot, subjectOf, pingLine, coordinatorFor } from "../threads.js";

// A made-up board: a box "store" labelled "Order\nstore" (wrapped) with a question and its answer, an arrow "flow" with a resolved thread, and a free text "title" with none.
const asked = { by: "user", text: "why a store?", at: 1000 };
const answered = { by: "coordinator", text: "to keep orders", at: 2000 };
function board() {
  const store = { id: "store", type: "rectangle", x: 0, y: 0, width: 120, height: 60, version: 3, customData: { kept: 1, thread: { id: "th1", resolved: false, posts: [asked, answered] } } };
  const label = { id: "store-label", type: "text", x: 30, y: 5, width: 60, height: 50, text: "Order\nstore", originalText: "Order store", containerId: "store" };
  const flow = { id: "flow", type: "arrow", x: 200, y: 30, width: 100, height: 0, points: [[0, 0], [100, 0]], customData: { thread: { id: "th2", resolved: true, posts: [asked] } } };
  const title = { id: "title", type: "text", x: 0, y: -100, width: 50, height: 25, text: "Title", originalText: "Title", containerId: null };
  return [store, label, flow, title];
}
const [store, label, flow, title] = board();
const els = [store, label, flow, title];

{
  assert.deepEqual(threadOf(store), { id: "th1", resolved: false, posts: [asked, answered] }, "an element's thread is read from its customData");
  assert.equal(threadOf(title), null, "an element without one has no thread");
  const messy = { customData: { thread: { posts: [{ by: "someone", text: "x" }, { by: "user", text: 5 }, { by: "user", text: "ok" }] } } };
  assert.deepEqual(threadOf(messy), { id: "", resolved: false, posts: [{ by: "user", text: "ok", at: null }] }, "posts by anyone else, or without text, are left out");
  assert.deepEqual([isOpen(store), isOpen(flow), isOpen(title)], [true, false, false], "only a thread with posts that is not resolved is open");
}
{
  const first = withPost(title, { by: "user", text: "rename?", at: 5 });
  assert.equal(threadOf(first).posts.length, 1, "a first post starts a thread");
  assert.ok(threadOf(first).id.length > 0, "a new thread gets an id");
  assert.equal(first.text, "Title", "and the element is otherwise left as it was");
  const more = withPost(store, { by: "user", text: "and later?", at: 3000 });
  assert.deepEqual(threadOf(more).posts.map((p) => p.text), ["why a store?", "to keep orders", "and later?"], "a post goes at the end of the thread");
  assert.deepEqual([threadOf(more).id, more.customData.kept], ["th1", 1], "it keeps the thread's id and the element's other customData");
  assert.equal(threadOf(withPost(flow, asked)).resolved, false, "a post on a resolved thread reopens it");
  assert.equal(threadOf(store).posts.length, 2, "the element given is not changed");
}
{
  assert.equal(threadOf(withResolved(store)).resolved, true, "resolving sets resolved");
  assert.equal(threadOf(withResolved(store)).posts.length, 2, "and keeps the posts");
  assert.equal(withResolved(title), null, "an element with no thread has nothing to resolve");
}
{
  assert.deepEqual(withoutThread({ kept: 1, thread: {} }), { kept: 1 }, "a copy drops the thread and keeps the rest");
  assert.equal(withoutThread({ thread: {} }), undefined, "and has no customData when nothing else is left");
  assert.equal(withoutThread(undefined), undefined, "an element without customData stays without");
}
{
  assert.deepEqual(threadChip(threadOf(store)), { label: "Answered", tone: "answered" }, "a thread whose newest post is the coordinator's is answered");
  assert.deepEqual(threadChip(threadOf(withPost(store, asked))), { label: "Waiting", tone: "waiting" }, "one whose newest post is the user's waits");
  assert.equal(threadChip(threadOf(flow)).label, "Resolved", "a resolved thread says so");
}
{
  const view = { x: 10, y: 20, zoom: 2 };
  assert.deepEqual(pinsFor(els, view), [{ id: "store", x: 250, y: 20, count: 2 }], "a pin sits at the top right of each element with an open thread, in pane px, with its post count");
  assert.deepEqual(screenBox(flow, view), { x: 410, y: 80, width: 200, height: 0 }, "an arrow's box comes from its points");
}
{
  const pane = { width: 800, height: 600 }, card = { width: 300, height: 400 };
  assert.deepEqual(cardSpot({ x: 100, y: 50, width: 120, height: 60 }, pane, card), { x: 236, y: 50 }, "a card goes right of its element, level with its top");
  assert.deepEqual(cardSpot({ x: 500, y: 50, width: 120, height: 60 }, pane, card), { x: 184, y: 50 }, "with no room on the right it goes left of the element");
  assert.deepEqual(cardSpot({ x: 100, y: 500, width: 120, height: 60 }, pane, card), { x: 236, y: 184 }, "near the bottom it moves up to stay inside the pane");
  assert.deepEqual(cardSpot({ x: -400, y: -50, width: 100, height: 60 }, pane, card), { x: 16, y: 16 }, "an element off the pane's top left keeps the card inside it");
  assert.deepEqual(cardSpot({ x: 50, y: 50, width: 700, height: 60 }, pane, card), { x: 16, y: 50 }, "an element too wide for either side keeps the card on the pane");
}
{
  assert.equal(subjectOf(els, "store"), "Order store", "a box is named by its label as typed");
  assert.equal(subjectOf(els, "flow"), "arrow", "an unlabelled element is named by its type");
  assert.equal(subjectOf(els, "gone"), null, "a deleted element has no subject");
  const line = pingLine(els, "store", "why\nnot\r\ntwo?", "/tmp/designs/a.excalidraw");
  assert.equal(line, '[Design comment store] Order store: why not two?. File: /tmp/designs/a.excalidraw. Answer with hdesign answer /tmp/designs/a.excalidraw store "<answer>".', "the ping names the element, the post, the file and how to answer");
  assert.ok(!/[\r\n]/.test(pingLine([store, { ...label, originalText: "a\nb" }], "store", "x", "/tmp/my\ndesigns/a b.excalidraw")), "the ping has no newline, whatever the label, post or path holds");
}
{
  const terms = [{ address: "t1", labels: { design: "/x/other.excalidraw" } }, { address: "t2" }, { address: "t3", labels: { design: "/x/a.excalidraw" } }];
  assert.equal(coordinatorFor(terms, "/x/a.excalidraw"), "t3", "the coordinator is the terminal whose design label is the file");
  assert.equal(coordinatorFor(terms, "/x/none.excalidraw"), null, "no terminal with the file: no coordinator");
}
console.log("threads ok");
