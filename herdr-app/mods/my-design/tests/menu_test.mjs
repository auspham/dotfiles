import assert from "node:assert/strict";
import { menuItems, keyItem, SEPARATOR, LAYER_MOVES } from "../menu.js";
import { moveLayers } from "../order.js";

const names = (items) => items.map((item) => (item === SEPARATOR ? "|" : item.label));
const box = { id: "a", type: "rectangle", locked: false };

assert.deepEqual(names(menuItems("element", [box], true)), [
  "Cut", "Copy", "Paste", "|", "Copy styles", "Paste styles", "|", "Send backward", "Bring forward", "Send to back", "Bring to front", "|",
  "Flip horizontal", "Flip vertical", "|", "Duplicate", "Lock", "|", "Comment", "|", "Delete",
], "the element menu lists master's items in master's order and groups, Comment alone before Delete");
assert.deepEqual(names(menuItems("canvas", [], true)), ["Paste", "|", "Select all", "|", "Toggle grid", "Dark mode"], "the canvas menu has Paste, Select all, the grid and the theme, and no Comment");
assert.equal(names(menuItems("canvas", [], true, { dark: true })).at(-1), "Light mode", "the theme item offers Light mode while the pane is dark");
assert.deepEqual([true, false].map((mac) => menuItems("canvas", [], mac).find((item) => item.id === "grid").shortcut), ["Cmd+'", "Ctrl+'"], "the grid item shows Cmd+' on a Mac and Ctrl+' elsewhere");
assert.equal(menuItems("canvas", [], true).at(-1).shortcut, "Option+Shift+D", "the theme item shows Alt+Shift+D, as Option on a Mac");
assert.deepEqual(names(menuItems("element", [box, { ...box, id: "b" }], true)).slice(-3), ["Lock", "|", "Delete"], "with several selected there is no Comment, since a thread is on one element");
assert.equal(names(menuItems("element", [box, { ...box, id: "b", locked: true }], true)).includes("Unlock"), true, "Lock reads Unlock when a selected element is locked");
{
  const shortcuts = (mac) => Object.fromEntries(menuItems("element", [box], mac).filter((item) => item !== SEPARATOR).map((item) => [item.id, item.shortcut]));
  const mac = shortcuts(true), other = shortcuts(false);
  assert.deepEqual([mac.cut, mac.copyStyles, mac.sendToBack, mac.flipHorizontal, mac.lock, mac.delete, mac.comment], ["Cmd+X", "Cmd+Option+C", "Cmd+Option+[", "Shift+H", "Cmd+Shift+L", "Delete", ""], "on a Mac the shortcuts read as master spells them; Comment has none");
  assert.deepEqual([other.cut, other.copyStyles, other.sendToBack, other.bringToFront], ["Ctrl+X", "Ctrl+Alt+C", "Ctrl+Shift+[", "Ctrl+Shift+]"], "elsewhere Ctrl and Alt, and Shift for back and front");
  assert.equal(menuItems("element", [box], true).find((item) => item.danger)?.id, "delete", "only Delete is drawn in red");
}
{
  const key = (k, modifiers = {}) => ({ key: k, modifiers: { control: false, platform: false, alt: false, shift: false, ...modifiers } });
  assert.deepEqual(["x", "c", "v"].map((k) => keyItem(key(k, { platform: true }), true)), ["cut", "copy", "paste"], "Cmd+X, C and V cut, copy and paste on a Mac");
  assert.equal(keyItem(key("c", { control: true }), true), null, "Ctrl+C is not copy on a Mac");
  assert.equal(keyItem(key("v", { control: true }), false), "paste", "Ctrl+V pastes elsewhere");
  assert.deepEqual(["c", "v"].map((k) => keyItem(key(k, { platform: true, alt: true }), true)), ["copyStyles", "pasteStyles"], "Cmd+Option+C and V copy and paste styles");
  assert.deepEqual([keyItem(key("H", { shift: true }), true), keyItem(key("v", { shift: true }), true)], ["flipHorizontal", "flipVertical"], "Shift+H and Shift+V flip");
  for (const k of ["[", "]", "d"]) assert.equal(keyItem(key(k, { platform: true }), true), null, `Cmd+${k} is left to Herdr`);
  assert.equal(keyItem(key("l", { platform: true, shift: true }), true), null, "Cmd+Shift+L is left to Herdr");
  assert.equal(keyItem(key("h"), true), null, "a plain h is still the Hand tool");
}
{
  const stack = ["a", "b", "c"].map((id) => ({ id, type: "rectangle" }));
  const after = (item) => moveLayers(stack, ["b"], LAYER_MOVES[item]).map((el) => el.id).join("");
  assert.deepEqual(["sendBackward", "bringForward", "sendToBack", "bringToFront"].map(after), ["bac", "acb", "bac", "acb"], "each z-order item moves the selection the way its name says");
  const top = (item) => moveLayers([...stack, { id: "d", type: "rectangle" }], ["a"], LAYER_MOVES[item]).map((el) => el.id).join("");
  assert.deepEqual([top("bringForward"), top("bringToFront")], ["bacd", "bcda"], "forward steps one, to front goes all the way");
  const bottom = (item) => moveLayers([...stack, { id: "d", type: "rectangle" }], ["d"], LAYER_MOVES[item]).map((el) => el.id).join("");
  assert.deepEqual([bottom("sendBackward"), bottom("sendToBack")], ["abdc", "dabc"], "backward steps one, to back goes all the way");
}
console.log("menu ok");
