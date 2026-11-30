import assert from "node:assert/strict";
import { paneBindings, keyEvent, boundKey } from "../panekeys.js";
import { arrowKeyAction } from "../arrowkeys.js";
import { keyItem } from "../menu.js";
import { historyKey } from "../history.js";

// Whether one of the pane's key handlers does something with the key, with one element selected.
const paneUses = (e, mac) => {
  const cmd = e.modifiers.control || e.modifiers.platform;
  return Boolean(arrowKeyAction(e, 1) || keyItem(e, mac) || historyKey(e, mac ? "macos" : "linux") || (cmd && e.key === "a") || e.key === "backspace");
};
const strokes = (mac) => paneBindings(mac).map((b) => b.keystroke);

assert.deepEqual(keyEvent("cmd-shift-z"), { key: "z", keystroke: "cmd-shift-z", modifiers: { control: false, platform: true, alt: false, shift: true, function: false } }, "a chord becomes the key event on_key_down would give");
assert.equal(keyEvent("alt-backspace").key, "backspace", "the key is the last part of the chord");
for (const mac of [true, false]) {
  for (const b of paneBindings(mac)) assert.ok(paneUses(keyEvent(b.keystroke), mac), `${b.keystroke} is bound only because the pane uses it`);
  assert.ok(paneBindings(mac).every((b) => b.context === "MyDesign" && b.action.startsWith("my_design_")), "every binding sits under the pane's own key context");
}
{
  // Made-up keymap sections that bind some of the pane's keys and some it never uses.
  const herdrMac = ["cmd-c", "cmd-v", "cmd-left", "alt-right", "cmd-up", "ctrl-v", "cmd-backspace"];
  const herdrOther = ["ctrl-v", "ctrl-shift-z", "ctrl-right", "alt-up", "ctrl-shift-c", "ctrl-backspace"];
  assert.deepEqual(herdrMac.filter((k) => strokes(true).includes(k)), ["cmd-c", "cmd-v", "cmd-left", "alt-right"], "on a Mac the pane takes back the keys it uses and leaves Cmd+Up, Ctrl+V and Cmd+Backspace to Herdr");
  assert.deepEqual(herdrOther.filter((k) => strokes(false).includes(k)), ["ctrl-v", "ctrl-shift-z", "ctrl-right", "alt-up"], "elsewhere it takes back Ctrl+V, redo, Ctrl+Arrow and Alt+Arrow and leaves the rest");
  assert.ok(!strokes(true).some((k) => k.startsWith("ctrl-")) && !strokes(false).some((k) => k.startsWith("cmd-")), "each platform binds its own command key only");
}
{
  const calls = [];
  const cx = { propagate() { calls.push("propagate"); }, stop_propagation() { calls.push("kept"); } };
  const pane = { editor: null, card: null, onKey(e) { calls.push(e.keystroke); } };
  const copy = paneBindings(true).find((b) => b.keystroke === "cmd-c");
  boundKey(pane, copy, cx);
  boundKey({ ...pane, editor: { id: "t" } }, copy, cx);
  boundKey({ ...pane, card: { id: "box" } }, copy, cx);
  assert.deepEqual(calls, ["kept", "cmd-c", "propagate", "propagate"], "a bound key is kept from Herdr and runs the pane's own handling, and goes on to Herdr while a label or a reply is being typed");
}
