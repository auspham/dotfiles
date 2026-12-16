import assert from "node:assert/strict";
import { EMPTY_SCENE, defaultDesignFile, designPanes, designTarget, sessionName } from "../design.js";

const coord = { address: "t1", labels: { role: "coordinator", "herdr.space": "sp1", "claude.session": "s1" } };
const child = { address: "t2", labels: { role: "child", coord: "t1" } };
const orphan = { address: "t3", labels: { role: "child", coord: "t9" } };
const shell = { address: "t4", labels: {} };
const terminals = [coord, child, orphan, shell];
const panes = [
  { pane: "p1", tab: "a", terminal: "t1" },
  { pane: "p2", tab: "b", terminal: "t2" },
  { pane: "p3", tab: "c", terminal: "t4" },
];
const at = (terminal, tab = "x") => ({ terminal, tab });

assert.equal(designTarget(at("t1"), terminals, panes), coord, "a focused coordinator is the target");
assert.equal(designTarget(at("t2"), terminals, panes), coord, "a focused child targets the coordinator in its coord label");
assert.equal(designTarget(at("t3"), terminals, panes), null, "a child whose coordinator is gone has no target");
assert.equal(designTarget(at("t4"), terminals, panes), null, "a plain terminal has no target");
assert.equal(designTarget(null, terminals, panes), null, "nothing focused has no target");

const drawn = [...panes, { pane: "d1", tab: "a", terminal: null, mod: "my-design" }];
assert.equal(designTarget(at(null, "a"), terminals, drawn), coord, "a focused drawing pane targets the coordinator in its tab");
assert.equal(designTarget(at(null, "b"), terminals, drawn), coord, "a focused mod pane beside a child targets that child's coordinator");
assert.equal(designTarget(at(null, "c"), terminals, drawn), null, "a focused mod pane beside no agent has no target");

const drawer = { address: "t5", labels: { role: "child", coord: "t1", design: "/h/t5.excalidraw" } };
const blank = { address: "t6", labels: { role: "child", coord: "t1", design: "" } };
const withOwn = [...terminals, drawer, blank];
const ownPanes = [...panes, { pane: "p5", tab: "e", terminal: "t5" }, { pane: "p6", tab: "f", terminal: "t6" }, { pane: "p7", tab: "g", terminal: "t5" }, { pane: "p8", tab: "g", terminal: "t1" }];
assert.equal(designTarget(at("t5"), withOwn, ownPanes), drawer, "a focused child with its own drawing targets itself");
assert.equal(designTarget(at("t6"), withOwn, ownPanes), coord, "a focused child with an empty design label targets its coordinator");
assert.equal(designTarget(at(null, "e"), withOwn, ownPanes), drawer, "a focused mod pane beside a child with its own drawing targets that child");
assert.equal(designTarget(at(null, "f"), withOwn, ownPanes), coord, "a focused mod pane beside a child without a drawing targets its coordinator");
assert.equal(designTarget(at(null, "g"), withOwn, ownPanes), drawer, "a shown child with its own drawing wins over the coordinator in the tab");

assert.equal(defaultDesignFile("/h", coord, "a-pham-03"), "/h/.claude/coordinator/spaces/sp1/designs/a-pham-03.excalidraw", "the default drawing is named after the session");
assert.equal(defaultDesignFile("/h", coord, null), "/h/.claude/coordinator/spaces/sp1/designs/t1.excalidraw", "an unnamed session's drawing is named after its terminal");
assert.equal(defaultDesignFile("/h", coord, "../x"), "/h/.claude/coordinator/spaces/sp1/designs/t1.excalidraw", "a session name that could escape the folder is not used");
assert.equal(defaultDesignFile("/h", { address: "t1", labels: { "herdr.space": ".." } }, "n"), null, "a space id that could escape has no default drawing");
assert.equal(defaultDesignFile("/h", { address: "t1", labels: {} }, "n"), null, "a terminal without a space has no default drawing");

const texts = ["{ half", JSON.stringify({ sessionId: "s0", name: "other" }), JSON.stringify({ sessionId: "s1", name: "a-pham-03" })];
assert.equal(sessionName(texts, "s1"), "a-pham-03", "the session name comes from the matching session file");
assert.equal(sessionName(texts, "s2"), null, "an unknown session has no name");
assert.equal(sessionName(texts, undefined), null, "a terminal without a session has no name");

const inTab = (terminal, tab) => ({ terminal, tab });
assert.deepEqual(designPanes(inTab("t1", "a"), drawn), { own: panes[0], drawing: drawn[3] }, "the drawing pane is the my-design pane in the focused tab");
assert.deepEqual(designPanes(inTab("t1", "a"), panes), { own: panes[0], drawing: null }, "without a my-design pane in the tab the drawing is closed");
assert.deepEqual(designPanes(inTab("t2", "b"), drawn), { own: panes[1], drawing: null }, "a child's tab has no drawing while the coordinator's tab has one");
assert.equal(designPanes(inTab(null, "a"), drawn).own, null, "a focused drawing pane has no agent pane of its own");
assert.deepEqual(designPanes(null, drawn), { own: null, drawing: null }, "nothing focused has no panes");

const scene = JSON.parse(EMPTY_SCENE);
assert.deepEqual([scene.type, scene.elements, scene.appState.viewBackgroundColor], ["excalidraw", [], "#ffffff"], "a new drawing is an empty Excalidraw scene");

console.log("design_test: ok");
