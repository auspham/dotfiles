import assert from "node:assert/strict";
import { layoutItems, placeThreads, drawnPx, threadBlocks, blockClick, ADD_KEY } from "../comment_layout.js";
import { wrapSpans, textPx } from "../comment_wrap.js";
import { threadCard, cardHeight, cardWidth, postHeight, textHeight, headLabel, ago, inputRows, editorHeight, actionRects, actionAt, PX, BTN, FOLD_LINES } from "../comment_card.js";
import { newThread, patchLast, addReply, setResolved } from "../comment_threads.js";
import { threadChip, taskNames } from "../comment_status.js";
import { writeMode, inlineMode, queueLabel, barTitle, queuedText, barShows } from "../comment_bar.js";
import { splitSources } from "../comment_anchor.js";

const text = (rows) => prose(rows.filter((r) => r.kind === "text").map((r) => r.spans));
const wrapPx = (s, w) => wrapSpans([{ s }], w);
const prose = (lines) => lines.map((l) => l.map((sp) => sp.s).join("").trimEnd());
assert.deepEqual(prose(wrapPx("one two three four", 90)), ["one two", "three four"], "wraps at word breaks by estimated width");
assert.ok(wrapPx("x".repeat(200), 100).length > 1, "breaks a word wider than the line");
assert.deepEqual(wrapPx("", 200), [[]], "an empty line stays one empty line");
assert.equal(textPx("WWWW"), textPx("iiii"), "every character takes one advance in the monospace comment font");
assert.equal(textPx("界"), 2 * textPx("a"), "a glyph past Latin-1 counts two cells, since its fallback font may draw it wide");
// Fira Code at 13px in a screenshot of a farewell answer: this 74-character line's ink spans 589px over 73 advances, so one advance is at most 589 / 73 px.
const SHOT = "that farewell(\"Ada\") returns \"Goodbye, Ada!\", so node greet_test.mjs fails";
assert.ok(textPx(SHOT) / 74 >= 589 / 73 && textPx(SHOT) / 74 < 8.3, "estimates a line at least as wide as Fira Code draws it, and not much wider");

const anchor = { lines: [{ side: "new", n: 3, text: "let x = 2" }], before: [], after: [] };
const t = newThread({ id: "cabc123", path: "a.js", anchor, q: "Why is this two?", now: 1 });
const open = { collapsed: false, outdated: false, expanded: false, names: {} };
const card = (th, s = open) => threadCard(th, 600, s);
const who = (th) => card(th).posts.map((p) => p.name);
assert.equal(card(t).head, "Line 3", "the header names the line");
assert.deepEqual(card(t).chip, { label: "Queued", tone: "queued" }, "a new comment's header says it is queued");
assert.deepEqual([who(t), card(t).posts[0].queued], [["You"], true], "a queued comment is the user's post, marked pending");
assert.equal(card(t).foot, "Edit or delete the queued comment…", "a queued thread's footer says a click edits it");
const retry = card(patchLast([t], t.id, { a: "Could not send to fixer: exit 1" })[0]).posts[0];
assert.deepEqual([text(retry.rows).join(" "), retry.tone], ["Why is this two? Not sent: Could not send to fixer: exit 1 Send all tries again.", "error"], "a queued comment whose send failed says why and that Send all retries it");
const sent = patchLast([t], t.id, { status: "sent", to: { address: "t7", name: "Farewell function in greet.js" } })[0];
assert.equal(card(sent).chip.label, "Waiting for Farewell function in greet.js", "a comment sent to an agent names it while waiting");
assert.equal(card(sent, { ...open, names: { t7: "farewell" } }).chip.label, "Waiting for farewell", "the agent goes by its task label, not its tab title");
assert.deepEqual([who(sent), card(sent).foot], [["You"], "Waiting for an answer…"], "a waiting comment shows only the user's post");
const answered = patchLast([sent], t.id, { status: "done", a: "Because." })[0];
assert.deepEqual(card(answered, { ...open, names: { t7: "farewell" } }).posts.map((p) => [p.who, p.name]), [["you", "You"], ["agent", "farewell"]], "an answer is its own post under the agent's name");
assert.deepEqual([card(answered).foot, card(answered).chip.label], ["Reply…", "Answered"], "an answered thread invites a reply");
assert.equal(card(addReply([answered], t.id, "And three?", 2)[0]).posts.length, 3, "each comment and answer is a post of its own");
assert.equal(card(patchLast([t], t.id, { status: "error", a: "No answer came back." })[0]).posts[1].tone, "error", "a failed answer shows in the error tone");
assert.match(card(t, { ...open, collapsed: true }).marker, /^Line 3 · 0 replies · Why/, "a collapsed thread is one marker line that counts its replies");
assert.match(card({ ...t, resolved: true }).marker, /^Resolved · Line 3 · Why/, "a resolved thread shrinks to a marker");
assert.match(card(t, { ...open, outdated: true }).head, /^Line 3, no longer in this diff/, "an outdated thread says its lines are gone");
assert.equal(headLabel({ ...anchor, lines: [6, 7, 8, 9].map((n) => ({ side: "new", n, text: "x" })) }), "Lines 6-9", "a thread on several lines names the range");
assert.equal(headLabel({ ...anchor, lines: [{ side: "old", n: 2, text: "x" }] }), "Line 2 (removed)", "a thread on a removed line says so after the number");
const long = patchLast([sent], t.id, { status: "done", a: Array.from({ length: 40 }, (_, i) => `line ${i}`).join("\n") })[0];
assert.deepEqual([card(long).posts[1].rows.length, card(long).posts[1].more], [FOLD_LINES, 40 - FOLD_LINES], "a long answer folds after a few lines and counts the rest");
assert.equal(card(long, { ...open, expanded: true }).posts[1].rows.length, 40, "the open thread shows the whole answer");

const p1 = { who: "you", name: "You", at: 1, rows: [{ kind: "text", h: 20 }, { kind: "gap", h: 8 }, { kind: "code", h: 30 }], tone: "body", queued: false, more: 0 };
assert.equal(postHeight(p1), 2 * PX.pad + PX.meta + PX.gap + 58, "a post is its name row and the height of its rows plus padding");
assert.equal(postHeight({ ...p1, queued: true, more: 3 }), postHeight(p1) + PX.note + PX.line, "a queued note and Show more each add a row");
assert.equal(cardHeight({ head: "h", chip: { label: "", tone: "queued" }, posts: [p1, p1], foot: "", resolvable: false }), 2 * PX.margin + PX.border + PX.head + 2 * postHeight(p1) + PX.foot, "a card is its header, posts and footer plus margins");
assert.equal(cardHeight({ marker: "m" }), 2 * PX.margin + PX.border + PX.marker, "a marker card is one row");
assert.deepEqual([cardWidth(2000, 40), cardWidth(500, 40)], [PX.maxW, 460], "a card stays narrow on a wide pane and fits a narrow one");
const wordy = { ...t, exchanges: [{ ...t.exchanges[0], q: "word ".repeat(80) }] }, all = { ...open, expanded: true };
assert.ok(threadCard(wordy, 600, all).posts[0].rows.length < threadCard(wordy, 300, all).posts[0].rows.length, "a narrow card wraps onto more lines");
assert.deepEqual([ago(0, 30e3), ago(0, 5 * 60e3), ago(0, 3 * 3600e3), ago(0, 2 * 86400e3)], ["just now", "5m ago", "3h ago", "2d ago"], "times read as how long ago");
assert.deepEqual(taskNames([{ address: "t3m", labels: { task: "farewell" } }, { address: "t1" }]), { t3m: "farewell" }, "names only terminals that carry a task label");

const { items, heights } = layoutItems(3, 20, [{ after: 1, key: "b", h: 70 }, { after: -1, key: "top", h: 30 }]);
assert.deepEqual(items.map((i) => ("row" in i ? i.row : i.block.key)), ["top", 0, 1, "b", 2], "places blocks under their rows and outdated ones at the top");
assert.deepEqual(heights, [30, 20, 20, 70, 20], "gives each item its own height for the virtual list");
assert.deepEqual(layoutItems(2, [40, 20], []).heights, [40, 20], "keeps split rows' wrapped heights");

const parts = threadBlocks(t, card(t), 3), clickOn = (b) => blockClick(`unified${b.key}`);
assert.deepEqual(parts.map(clickOn), [{ op: "fold", id: t.id }, { op: "open", id: t.id }, { op: "write", id: t.id }], "clicking a card's chevron collapses it instead of opening it, its posts open it and its reply box starts writing in the card");
assert.equal(parts.reduce((h, b) => h + b.h, 0), cardHeight(card(t)), "an open card's pieces add up to its full height, so rows below do not shift");
assert.deepEqual(parts.map((b) => [b.after, b.last]), [[3, false], [3, false], [3, true]], "every piece of a card sits under the same row, and only the last closes its bottom edge");
assert.deepEqual([card(t).resolvable, card(sent).resolvable], [false, false], "a queued or waiting card has no Resolve row");
const replied = threadBlocks(answered, card(answered), 3);
assert.deepEqual(replied.map((b) => [b.part, clickOn(b).op]), [["head", "fold"], ["body", "open"], ["foot", "write"], ["resolve", "resolve"]], "an answered card's reply box writes in the card and its Resolve row is a click of its own");
assert.deepEqual([replied.reduce((h, b) => h + b.h, 0), replied.map((b) => b.last)], [cardHeight(card(answered)), [false, false, false, true]], "the Resolve row is counted in the card's height and closes its bottom edge");
assert.deepEqual(threadBlocks(t, card(t, { ...open, collapsed: true }), 3).map(clickOn), [{ op: "fold", id: t.id }], "clicking a collapsed thread's marker expands it");
const done = { ...t, resolved: true };
assert.deepEqual(threadBlocks(done, threadCard(done, 600, { ...open, collapsed: true }), 3).map(clickOn), [{ op: "open", id: t.id }], "a resolved thread's marker still opens it in the bar, even when it is also collapsed");
assert.deepEqual([blockClick(`split${ADD_KEY}`), blockClick("unified12")], [{ op: "add" }, null], "the Comment row opens the composer and a diff row is no block");
assert.ok([...parts, ...replied].every((b) => !/\d$/.test(b.key)), "a block key never ends in a digit, which pickRow reads as a row index");

const ctx = (n, text) => ({ kind: " ", old: n, number: n, text });
const rows = [{ kind: "@", text: "@@" }, ctx(1, "a"), { kind: "-", number: 2, text: "old" }, { kind: "+", number: 2, text: "let x = 2" }, ctx(3, "b")];
const gone = newThread({ id: "cgone00", path: "a.js", anchor: { ...anchor, lines: [{ side: "new", n: 9, text: "vanished" }] }, q: "?", now: 1 });
const unified = placeThreads([t, gone], rows, null);
assert.deepEqual(unified.placed.map((p) => p.after), [3], "a thread sits under its last anchored row");
assert.deepEqual(unified.outdated.map((x) => x.id), ["cgone00"], "a thread whose lines are gone is kept as outdated");
assert.deepEqual([...unified.marked], [3], "marks the anchored rows in the gutter");
const split = [rows[0], { kind: "pair", left: { ...rows[1] }, right: rows[1] }, { kind: "pair", left: rows[2], right: rows[3] }, { kind: "pair", left: { ...rows[4] }, right: rows[4] }];
assert.deepEqual(placeThreads([t], rows, splitSources(split, rows)).placed[0].after, 2, "in split mode a thread sits under the pair that draws its line");

const agent = { address: "t7", name: "fixer" };
assert.deepEqual(threadChip(patchLast([t], t.id, { status: "done", a: "ok", to: agent })[0]), { label: "Answered", tone: "answered" }, "an answered thread's chip is green Answered");
assert.deepEqual(threadChip(setResolved([t], t.id, true)[0]), { label: "Resolved", tone: "resolved" }, "a resolved thread's chip is Resolved whatever its last comment");
assert.deepEqual(threadChip(patchLast([t], t.id, { a: "exit 1" })[0]), { label: "Not sent", tone: "failed" }, "a queued comment whose send failed is Not sent");
assert.deepEqual(threadChip(patchLast([t], t.id, { status: "error", a: "cut off" })[0]), { label: "No answer", tone: "failed" }, "a sent comment whose answer failed is No answer, not Not sent");
assert.equal(threadChip(patchLast([t], t.id, { status: "held", to: agent })[0]).label, "Waiting for fixer", "a comment held for a busy agent waits for it");

assert.equal(writeMode(null, null), null, "a closed bar writes nothing");
assert.equal(writeMode({ mode: "new" }, null), "new", "new lines take a new comment");
assert.equal(writeMode({ mode: "thread" }, t), null, "a queued comment shows no input until Edit, so a reply never stacks on it");
assert.equal(writeMode({ mode: "thread", editing: true }, t), "edit", "Edit rewrites the queued comment");
assert.equal(writeMode({ mode: "thread" }, sent), null, "a thread waiting on its agent takes no reply");
assert.equal(writeMode({ mode: "thread" }, answered), "reply", "an answered thread takes a reply");


const writing = (mode, rows) => ({ ...open, write: { mode, rows } });
assert.deepEqual([inputRows("", 600), inputRows("a\nb\nc\nd", 600), inputRows("x\n".repeat(30), 600)], [2, 4, 8], "the reply box shows at least 2 rows, one per line typed, and at most 8");
assert.ok(inputRows("word ".repeat(80), 400) > inputRows("word ".repeat(80), 700), "a narrower card wraps typed text onto more rows");
assert.equal(cardHeight(card(answered, writing("reply", 3))), cardHeight(card(answered)) - PX.foot - PX.act + editorHeight(3) + BTN.row, "an open reply box makes the card as tall as its rows, its one action row taking the place of the Resolve row");
assert.equal(cardHeight(card(answered, writing("reply", 5))) - cardHeight(card(answered, writing("reply", 4))), PX.line, "each typed row grows the card by one line");
const replying = threadBlocks(answered, card(answered, writing("reply", 3)), 3);
assert.deepEqual(replying.map((b) => [b.part, clickOn(b).op, b.h]), [["head", "fold", replying[0].h], ["body", "open", replying[1].h], ["foot", "write", editorHeight(3)], ["actions", "actions", BTN.row + PX.margin + PX.border / 2]], "a reply box in the card is followed by one action row with Queue reply, Delete and Resolve");
assert.equal(replying.reduce((h, b) => h + b.h, 0), cardHeight(card(answered, writing("reply", 3))), "an open card's pieces still add up to its full height");
const editing = threadBlocks(t, card(t, writing("edit", 2)), 3);
assert.deepEqual(editing.map((b) => [b.part, clickOn(b).op]), [["head", "fold"], ["body", "open"], ["foot", "write"], ["actions", "actions"]], "rewriting a queued comment in the card has one action row for Save and Delete");
assert.equal(editing.reduce((h, b) => h + b.h, 0), cardHeight(card(t, writing("edit", 2))), "the queued comment's pieces add up to its full height");
assert.deepEqual([inlineMode({ mode: "thread" }, answered), inlineMode({ mode: "thread" }, answered, true), inlineMode({ mode: "thread" }, { ...answered, resolved: true }), inlineMode({ mode: "thread", editing: true }, t), inlineMode({ mode: "new" }, null)], ["reply", null, null, "edit", null], "an open, unfolded card writes in itself; a marker or a new comment leaves the bar to do it");
assert.deepEqual([barShows({ mode: "thread" }, answered, 0), barShows({ mode: "thread" }, answered, 1), barShows({ mode: "thread" }, { ...answered, resolved: true }, 0), barShows({ mode: "thread" }, t, 0)], [{ editor: false, queue: false }, { editor: false, queue: true }, { editor: true, queue: false }, { editor: true, queue: false }], "the bar steps aside for a card that writes itself, and stays for a resolved thread or a queued one before Edit");

const ops = (resolvable) => actionRects(600, resolvable).map((r) => r.op);
assert.deepEqual([ops(true), ops(false)], [["remove", "resolve", "queue"], ["remove", "queue"]], "Delete is leftmost and the primary button rightmost, with Resolve only when the thread can be resolved");
const rects = actionRects(600, true), [del, res, que] = rects;
assert.deepEqual([actionAt(del.x, 600, true), actionAt(res.x + res.w - 1, 600, true), actionAt(que.x + 1, 600, true)], ["remove", "resolve", "queue"], "x maps to the button drawn there");
assert.deepEqual([actionAt(del.x - 1, 600, true), actionAt(del.x + del.w, 600, true), actionAt(res.x - 1, 600, true), actionAt(que.x + que.w, 600, true), actionAt(res.x, 600, false)], [null, null, null, null, null], "an x between buttons or outside the row lands on none");
assert.ok(que.x + que.w <= 600 && del.x + del.w < res.x, "the buttons fit inside the card with Delete apart from the others");

console.log("my-changes comment layout: all checks passed");
assert.deepEqual(barShows({ mode: "thread", id: "gone" }, null, 2), { editor: false, queue: true }, "keeps the Send all strip when the open thread is gone");
assert.deepEqual(barShows(null, null, 1), { editor: false, queue: true }, "a queued comment keeps the Send all strip with nothing open");
assert.deepEqual(barShows({ mode: "new" }, null, 0), { editor: true, queue: false }, "new lines open the editor with nothing queued");
assert.deepEqual(barShows(null, null, 0), { editor: false, queue: false }, "nothing open and nothing queued shows no bar");
assert.deepEqual(["new", "reply", "edit", null].map(queueLabel), ["Queue comment", "Queue reply", "Save changes", null], "the editor's button says what it queues, and is absent with no input");
assert.deepEqual([barTitle("new", "Lines 6-9"), barTitle("reply", "Line 3"), barTitle(null, "Line 3")], ["New comment on Lines 6-9", "Reply on Line 3", "Thread on Line 3"], "the editor's title names the lines and what is being written");
assert.deepEqual([queuedText(1), queuedText(2)], ["1 comment queued", "2 comments queued"], "the Send all strip counts the queue");
assert.equal(drawnPx(828, 0.8), 1035, "a pane measured at zoom 0.8 splits its full drawn width");
assert.equal(drawnPx(700, 1), 700, "at zoom 1 a measured size is already in drawn units");
assert.deepEqual([undefined, 0, -1, NaN, "0.8", null].map((z) => drawnPx(640, z)), [640, 640, 640, 640, 640, 640], "a missing or unusable zoom leaves the measured size as it is");

const ids = card(answered).posts.map((p) => p.id);
assert.deepEqual([ids.length, new Set(ids).size, card(answered).posts.map((p) => p.text)], [2, 2, ["Why is this two?", "Because."]], "each post keeps its markdown and an id of its own for the selectable text");
assert.deepEqual(card(answered).posts.map((p) => p.id), ids, "a post keeps its id when the card is laid out again");

assert.equal(textHeight(p1), 58, "a post's text box is as tall as its counted rows");
