import assert from "node:assert/strict";
import { switchKeyAction, switchKey, switchTo, openSwitch, tabAction } from "../switchkeys.js";
import { newRectangle, newArrow, DEFAULT_STYLE } from "../build.js";
import { applyChanges } from "../scene.js";

const NONE = { control: false, platform: false, alt: false, shift: false, function: false };
const key = (k, mods = {}) => ({ key: k, keystroke: k, modifiers: { ...NONE, ...mods } });
const cx = { notify() {}, stop_propagation() {} };

// A pane with only what the switch reads, whose file counts its writes.
function pane(raw, selected) {
  const p = { scene: applyChanges({ raw: [], elements: [], background: "#ffffff" }, raw), selected, switching: null, writes: 0 };
  p.doc = { edit(changes) { p.writes++; p.scene = applyChanges(p.scene, changes); } };
  return p;
}
const box = { ...newRectangle({ x: 0, y: 0, width: 100, height: 60 }, DEFAULT_STYLE), id: "box" };
const typeOf = (p) => p.scene.raw.find((el) => el.id === "box").type;
const press = (p, k) => switchKey(p, switchKeyAction(k, openSwitch(p) !== null), cx);

{
  assert.deepEqual(switchKeyAction(key("tab"), false), { kind: "step", direction: "right" }, "Tab steps forward");
  assert.deepEqual(switchKeyAction(key("tab", { shift: true }), true), { kind: "step", direction: "left" }, "Shift+Tab steps back");
  assert.deepEqual([switchKeyAction(key("escape"), true), switchKeyAction(key("enter"), true)], [{ kind: "close" }, { kind: "close" }], "Esc or Enter with the row open closes it");
  assert.deepEqual([switchKeyAction(key("escape"), false), switchKeyAction(key("enter"), false), switchKeyAction(key("d"), true)], [null, null, null], "with the row closed Esc and Enter do what they always do, and other keys pass");
}
{
  const p = pane([box], ["box"]);
  press(p, key("tab"));
  assert.deepEqual([typeOf(p), p.writes, p.switching?.kind], ["rectangle", 0, "shape"], "the first Tab on a selected rectangle opens the row and changes nothing");
  press(p, key("tab"));
  assert.deepEqual([typeOf(p), p.writes, p.selected], ["diamond", 1, ["box"]], "the next Tab switches it to a diamond in one write, still selected");
  press(p, key("tab", { shift: true }));
  assert.equal(typeOf(p), "rectangle", "Shift+Tab switches it back");
  press(p, key("escape"));
  assert.deepEqual([p.switching, p.selected], [null, ["box"]], "Esc closes the row and keeps the selection");
  press(p, key("tab"));
  assert.equal(typeOf(p), "rectangle", "a Tab after closing opens the row again before it switches");
}
{
  const p = pane([box], ["box"]);
  press(p, key("tab"));
  switchTo(p, "ellipse", cx);
  assert.deepEqual([typeOf(p), p.writes, p.switching?.kind], ["ellipse", 1, "shape"], "a click on a type in the open row switches to it and leaves the row open");
  p.selected = [];
  assert.equal(openSwitch(p), null, "emptying the selection closes the row");
}
{
  const free = { ...newArrow({ x: 0, y: 200 }, { x: 100, y: 200 }, DEFAULT_STYLE), id: "free" };
  const p = pane([box, free], ["free"]);
  press(p, key("tab"));
  p.selected = ["box"];
  assert.equal(openSwitch(p), null, "selecting a shape instead of the arrow closes the row, as the kind changed");
  const none = pane([box], []);
  press(none, key("tab"));
  assert.deepEqual([none.switching, none.writes], [null, 0], "Tab with nothing to switch opens nothing");
}
{
  // Herdr's root takes Tab before on_key_down, so it reaches the pane as a bound action instead.
  let passed = 0;
  const tabCx = { ...cx, propagate() { passed++; } };
  const p = pane([box], ["box"]);
  tabAction(p, "right", tabCx);
  tabAction(p, "right", tabCx);
  assert.deepEqual([typeOf(p), passed], ["diamond", 0], "the Tab action opens the row, then switches the rectangle to a diamond, and keeps Tab from Herdr");
  tabAction(p, "left", tabCx);
  assert.equal(typeOf(p), "rectangle", "the Shift+Tab action switches it back");
  const none = pane([box], []);
  tabAction(none, "right", tabCx);
  const typing = pane([box], ["box"]);
  typing.editor = {};
  tabAction(typing, "right", tabCx);
  assert.deepEqual([passed, none.switching, typeOf(typing)], [2, null, "rectangle"], "with nothing to switch, or while typing, Tab goes on to Herdr as before");
}
console.log("switchkeys ok");
