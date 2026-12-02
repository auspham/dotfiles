import assert from "node:assert/strict";
import { copyPostSelection } from "../postcopy.js";
import { keyEvent } from "../panekeys.js";

const run = (pane, keystroke, mac = !keystroke.startsWith("ctrl")) => {
  const calls = [];
  const cx = { write_to_clipboard: (t) => calls.push(`clip:${t}`), stop_propagation: () => calls.push("stop") };
  return { handled: copyPostSelection(pane, keyEvent(keystroke), mac, cx), calls };
};

assert.deepEqual(run({ postSelection: "some words" }, "cmd-c"), { handled: true, calls: ["clip:some words", "stop"] }, "Cmd+C with text selected in a post copies that text and keeps the key from the element copy");
assert.deepEqual(run({ postSelection: "x" }, "ctrl-c", true), { handled: false, calls: [] }, "Ctrl+C on a Mac is not Copy");
assert.deepEqual(run({ postSelection: "some words" }, "ctrl-c"), { handled: true, calls: ["clip:some words", "stop"] }, "Ctrl+C copies the selected post text off a Mac");
assert.deepEqual(run({ postSelection: null }, "cmd-c"), { handled: false, calls: [] }, "with no post text selected, Cmd+C still copies the selected elements");
assert.deepEqual(run({ postSelection: "x" }, "cmd-v"), { handled: false, calls: [] }, "other keys are left alone while text is selected");
assert.deepEqual(run({ postSelection: "x" }, "cmd-shift-c"), { handled: false, calls: [] }, "Cmd+Shift+C is not Copy");

{
  const { boundKey, paneBindings } = await import("../panekeys.js");
  const calls = [];
  const cx = { write_to_clipboard: (t) => calls.push(`clip:${t}`), stop_propagation: () => calls.push("stop"), propagate: () => calls.push("propagate") };
  const copy = paneBindings(true).find((b) => b.keystroke === "cmd-c");
  boundKey({ mac: true, card: { id: "a" }, postSelection: "words", onKey: () => calls.push("elements") }, copy, cx);
  assert.deepEqual(calls, ["clip:words", "stop"], "the pane's Cmd+C binding copies post text even with the card open, instead of passing the key to Herdr");
}
