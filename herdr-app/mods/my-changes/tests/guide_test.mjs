import assert from "node:assert/strict";
import { validateGuide, parseGuide, guideBase, guideEntry, guideStats, sinceStats, canFinish, headMoved, guidePath, notifyTarget, shouldFinish, finishOutcome, deliveryAction, undeliveredToast, HOLD_MS, CHANGED, NOT_IN_GUIDE } from "../guide.js";
import { levelOf } from "../triage.js";

const HEAD = "a".repeat(40);
const file = (path, level, sig, reason = "why") => ({ path, level, sig, reason });
const raw = (over = {}) => ({
  name: "login", branch: "agent/login", base: "b".repeat(40), head: HEAD, at: 1, summary: "Looks fine", ...over,
  files: [file("src/a.js", "high", "M:3:1"), file("src/b.js", "skim", "A:10:0", "x".repeat(500))],
});

const dirty = raw();
dirty.files.push(file("../etc/passwd", "high", "M:1:1"), file("/abs", "high", "M:1:1"), file("c.js", "urgent", "M:1:1"), file("d.js", "high", "bad"), file("src/a.js", "skim", "M:3:1"), null, "str", { path: 7 });
const guide = validateGuide(dirty);
assert.deepEqual([...guide.files.keys()], ["src/a.js", "src/b.js"], "a guide file is validated and bad entries dropped");
assert.equal(guide.files.get("src/a.js").level, "high", "the first of two duplicate entries wins");
assert.equal(guide.files.get("src/b.js").reason.length, 200, "reasons are capped");
assert.equal(validateGuide(raw({ head: "nope" })), null, "a guide without a real head sha is rejected");
assert.equal(validateGuide([]), null);
assert.equal(parseGuide("{ not json"), null);
assert.equal(validateGuide(raw({ summary: "a\u0000b" + "y".repeat(900) })).summary.length, 600, "the summary is capped and stripped of control characters");
assert.equal(guidePath({ review: "yours", guide: "/tmp/g.json" }), "/tmp/g.json");
assert.equal(guidePath({ review: "pending", guide: "/tmp/g.json" }), null);
assert.equal(guidePath({ review: "yours", guide: "relative.json" }), null);

assert.deepEqual(guideEntry(guide, "src/a.js", "M:3:1", false), { level: "high", reason: "Coordinator: why", stale: false });
const changed = guideEntry(guide, "src/a.js", "M:4:1", false);
assert.deepEqual([changed.level, changed.reason, changed.stale], ["high", CHANGED, true], "a file whose sig changed is flagged as changed since the coordinator's review");
const missing = guideEntry(guide, "src/new.js", "A:1:0", false);
assert.deepEqual([missing.level, missing.reason], ["normal", NOT_IN_GUIDE], "a changed file missing from the guide is normal");

assert.equal(headMoved(guide, HEAD.slice(0, 12)), false);
assert.equal(headMoved(guide, "c".repeat(40)), true);
const paths = [["src/a.js", "M:3:1"], ["src/b.js", "A:10:0"], ["src/new.js", "A:1:0"]];
const stats = (moved) => guideStats(paths.map(([p, s]) => ({ level: guideEntry(guide, p, s, moved).level, reviewed: p === "src/a.js" })));
assert.deepEqual(stats(false), { needYou: 1, normal: 1, skim: 1, done: 1 });
assert.deepEqual(stats(true), { needYou: 3, normal: 0, skim: 0, done: 1 }, "a guide from an older HEAD marks every file as needing the user");

const skim = guideEntry(guide, "src/b.js", "A:10:0", false);
assert.equal(levelOf([{ level: "high", text: "adds a bare except" }], skim), "high", "a coordinator skim does not hide a high rule flag");
assert.equal(levelOf([], skim), "skim");
const raised = levelOf([{ level: "high", text: "adds a bare except" }], skim);
assert.deepEqual(guideStats([{ level: raised, reviewed: false }, { level: raised, reviewed: true }]), { needYou: 2, normal: 0, skim: 0, done: 1 }, "a skim file raised by a rule flag counts as needing the user");

assert.equal(canFinish({ needYou: 2, done: 1 }), false, "Done reviewing is enabled only when every Look closely file is reviewed");
assert.equal(canFinish({ needYou: 2, done: 2 }), true);
assert.equal(canFinish({ needYou: 0, done: 0 }), true, "with nothing to look closely at, Done reviewing is enabled");
const H = (reviewed) => ({ level: "high", reviewed }), N = (reviewed) => ({ level: "normal", reviewed });
assert.equal(canFinish(sinceStats([H(true), H(false)])), false, "Since review needs only Look closely files: Done waits while one is unticked");
assert.equal(canFinish(sinceStats([H(true), N(false)])), true, "Since review needs only Look closely files: unticked normal files do not block Done");
assert.equal(canFinish(sinceStats([N(false), { level: "skim", reviewed: false }])), true, "Since review with none Look closely, Done is available at once");
assert.equal(canFinish(sinceStats([])), true, "since the review with no files listed, nothing changed so Done reviewing is ready");
assert.deepEqual([sinceStats([H(true), H(false), N(false)]).done, sinceStats([H(true), H(false), N(false)]).needYou], [1, 2], "since the review, the count is ticked over Look closely files");
assert.equal(sinceStats([]).since, true, "the since flag stays for the banner wording");
assert.equal(guidePath({ review: "reviewed", guide: "/g.json" }), "/g.json", "a reviewed child keeps its banner so it can show the Reviewed mark");

const labels = { coord: "t2b", task: "login" };
assert.deepEqual(notifyTarget(labels), { coord: "t2b", task: "login", text: "[Changes tab] The user finished reviewing login (clicked Done reviewing). Ask them before merging or closing it." }, "the coordinator is told when the user finishes a review");
assert.equal(notifyTarget({ task: "login" }), null, "no coordinator label means no message");
assert.equal(notifyTarget({ coord: "t2b" }), null, "no task label means no message");
assert.equal(notifyTarget(undefined), null);
for (const coord of ["--force", "t2b --force", "", "../x", "t2b\nx"]) assert.equal(notifyTarget({ coord, task: "login" }), null, "a malformed coordinator address is not used");

assert.equal(shouldFinish({ review: "yours" }, false), true, "a first click finishes");
assert.equal(shouldFinish({ review: "yours" }, true), false, "a second click while finishing sends nothing");
assert.equal(shouldFinish({ review: "reviewed" }, false), false, "an already reviewed child is not announced again");

assert.deepEqual(finishOutcome(true, true, "login"), { jump: true, note: "", toast: { title: "Marked login reviewed. Told its coordinator.", level: "success" } }, "a finished review goes back to the coordinator with a confirmation");
assert.deepEqual(finishOutcome(true, false, "login"), { jump: true, note: "", toast: { title: "Marked login reviewed. Could not tell its coordinator.", level: "warning" } }, "the toast says so when the coordinator could not be told");
assert.deepEqual(finishOutcome(false, false, "login"), { jump: false, note: "Could not mark it reviewed", toast: null }, "a failed label keeps the user on the child with a note");
assert.deepEqual(finishOutcome(true, false, null), { jump: false, note: "Marked reviewed; could not tell the coordinator", toast: null }, "without a usable coord the user stays on the child and sees the note");

assert.deepEqual(finishOutcome(true, false, "login", true), { jump: true, note: "", toast: { title: "Marked login reviewed. Will tell its coordinator when it is free.", level: "success" } }, "a message held for a blocked coordinator still jumps back and says it will tell it later");
assert.equal(deliveryAction("working", 0), "send", "a busy coordinator is told at once, since it queues typed input");
assert.equal(deliveryAction("idle", 0), "send");
assert.equal(deliveryAction(null, 0), "send", "a coordinator without a status is told at once");
assert.equal(deliveryAction("blocked", 0), "wait", "a blocked coordinator is not typed into, since its open dialog would swallow the text");
assert.equal(deliveryAction("blocked", HOLD_MS - 1), "wait");
assert.equal(deliveryAction("blocked", HOLD_MS), "give-up", "the message is dropped with a warning after ten minutes blocked");
assert.equal(deliveryAction("working", HOLD_MS * 2), "send", "a coordinator freed late is still told");
assert.equal(deliveryAction({ app: "claude-code", state: "blocked" }, 0), "wait", "a terminal's status is an object, and its blocked state still holds the message");
assert.equal(deliveryAction({ app: "claude-code", state: "idle" }, 0), "send", "an idle coordinator is told at once");
assert.equal(deliveryAction({ app: "claude-code", state: "blocked" }, HOLD_MS), "give-up");
assert.deepEqual(undeliveredToast("login"), { title: "Could not tell the coordinator that login was reviewed. Tell it yourself.", level: "warning" }, "the give-up warning names the task");

const named = validateGuide(raw({ baseBranch: "austinpham/\u0000onboarding" + "z".repeat(200) }));
assert.equal(named.baseBranch, ("austinpham/ onboarding" + "z".repeat(200)).slice(0, 120), "the base branch name is capped and stripped of control characters");
assert.equal(validateGuide(raw({ baseBranch: 7 })).baseBranch, "", "a non-string base branch name is dropped");
assert.equal(validateGuide(raw()).baseBranch, "", "a guide without a base branch name still loads");
assert.deepEqual(guideBase(validateGuide(raw({ baseBranch: "austinpham/onboarding" }))), { name: "austinpham/onboarding", rev: "b".repeat(40) }, "the branch range starts at the guide's fork point and names the child's base branch");
assert.deepEqual(guideBase(validateGuide(raw())), { name: "bbbbbbb", rev: "b".repeat(40) }, "a guide without a base branch name labels the range with the short fork point sha");
assert.equal(guideBase(null), null, "without a guide the usual base lookup applies");

console.log("my-changes guide: all checks passed");
