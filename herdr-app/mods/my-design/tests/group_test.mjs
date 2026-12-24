import assert from "node:assert/strict";
import { pressSelection, clickSelection, boxSelection, rightClickSelection, selectAll, selectWritten } from "../select.js";
import { canGroup, enterGroup, leaveGroup, groupChanges, ungroupChanges, withGroups } from "../group.js";
import { applyChanges, parseScene } from "../scene.js";
import { menuItems, keyItem, SEPARATOR } from "../menu.js";
import { duplicateChanges } from "../duplicate.js";
import { layerChanges, moveLayers, placesOf } from "../order.js";
import { setLabel } from "../editing.js";
import { erasedAlong } from "../erase.js";
import { DEFAULT_STYLE } from "../build.js";

// Four filled boxes in a row, the first labelled.
const box = (id, x, groupIds = []) => ({ id, type: "rectangle", x, y: 0, width: 100, height: 60, backgroundColor: "#a5d8ff", groupIds });
const label = (groupIds = []) => ({ id: "a-label", type: "text", x: 30, y: 20, width: 40, height: 20, text: "A", containerId: "a", groupIds });
const sceneOf = (raw) => parseScene(JSON.stringify({ elements: raw })).scene;
const ids = (elements) => elements.map((el) => el.id);
// a and b grouped inside a group with c; d on its own.
const nested = sceneOf([box("a", 0, ["in", "out"]), label(["in", "out"]), box("b", 200, ["in", "out"]), box("c", 400, ["out"]), box("d", 600)]).elements;
const at = (x, more = {}) => ({ point: { x, y: 30 }, zoom: 1, shift: false, ...more });
const sorted = (list) => [...list].sort();

{
  const press = pressSelection(nested, [], at(50));
  assert.deepEqual([sorted(press.selected), press.kind], [["a", "b", "c"], "move"], "a press on a member selects its outermost group, labels aside, and drags it");
  const shift = pressSelection(nested, ["d"], at(250, { shift: true }));
  assert.deepEqual(sorted(shift.selected), ["a", "b", "c", "d"], "Shift-press adds the whole group");
  const off = pressSelection(nested, shift.selected, at(450, { shift: true }));
  assert.deepEqual(clickSelection(nested, off.selected, off), ["d"], "Shift-click on a member takes the whole group off");
  const plain = pressSelection(nested, shift.selected, at(450));
  assert.deepEqual(sorted(clickSelection(nested, plain.selected, plain)), ["a", "b", "c"], "a plain click among several keeps the group it hit");
}
{
  const start = { selected: [], editing: null };
  const drag = (to) => sorted(boxSelection(nested, start, { x: -10, y: -10 }, { x: to, y: 70 }));
  assert.deepEqual(drag(310), [], "a box around part of a group takes none of it");
  assert.deepEqual(drag(510), ["a", "b", "c"], "a box around all of a group takes it");
  assert.deepEqual(sorted(rightClickSelection(nested, [], at(250)).selected), ["a", "b", "c"], "a right-click on a member selects the group");
  assert.deepEqual(sorted(selectAll(nested)), ["a", "b", "c", "d"], "Select all takes groups and loose elements");
  assert.deepEqual(sorted(selectWritten(nested, ["b"], [])), ["a", "b", "c"], "undo selects the group of what it wrote back");
}
{
  const all = ["a", "b", "c"];
  assert.equal(enterGroup(nested, all, "a", null), "out", "a double-click on a selected group goes into it");
  const inner = withGroups(nested, ["a"], "out");
  assert.deepEqual(inner, ["a", "b"], "inside it, the group within is picked whole");
  assert.equal(enterGroup(nested, inner, "a", "out"), "in", "a second double-click goes one level further in");
  assert.deepEqual(withGroups(nested, ["a"], "in"), ["a"], "where one element is picked by itself, for Comment and Enter");
  assert.equal(enterGroup(nested, ["a"], "a", "in"), null, "a double-click on that element opens its label");
  assert.equal(enterGroup(nested, [], "a", null), null, "a double-click on an unselected group does not go in");
  const sibling = pressSelection(nested, ["a"], at(250, { editing: "in" }));
  assert.deepEqual([sibling.selected, sibling.editing], [["b"], "in"], "a press on another member stays inside");
  const outside = pressSelection(nested, ["a"], at(650, { editing: "in" }));
  assert.deepEqual([outside.selected, outside.editing], [["d"], null], "a press on another element leaves the group");
  assert.deepEqual(pressSelection(nested, ["a"], at(900, { editing: "in" })).editing, null, "and so does one on empty canvas");
  assert.equal(rightClickSelection(nested, ["a"], at(650, { editing: "in" })).editing, null, "or a right-click outside it");
  const up = leaveGroup(nested, ["a"], "in");
  assert.deepEqual(up, { editingGroup: "out", selected: ["a", "b"] }, "Esc steps out one level, selecting the group left");
  assert.deepEqual(leaveGroup(nested, up.selected, "out"), { editingGroup: null, selected: ["a", "b", "c"] }, "then the outer group");
  assert.deepEqual(leaveGroup(nested, all, null), { editingGroup: null, selected: [] }, "then nothing");
}

// The file after a write, as the pane shows it.
const after = (raw, written) => applyChanges(sceneOf(raw), written.changes, written.layer).raw;
const groupsIn = (raw) => Object.fromEntries(raw.map((el) => [el.id, el.groupIds]));
const loose = [box("a", 0), label(), box("b", 200), box("c", 400), box("d", 600)];

{
  const written = groupChanges(loose, ["a", "c"], null);
  const grouped = after(loose, written);
  const [g] = written.changes[0].groupIds;
  assert.deepEqual(groupsIn(grouped), { b: [], a: [g], "a-label": [g], c: [g], d: [] }, "Group puts the elements and their labels in one new group");
  assert.deepEqual(ids(grouped), ["b", "a", "a-label", "c", "d"], "and brings them together under the topmost");
  const was = placesOf(loose, written.layer.ids);
  assert.deepEqual(ids(applyChanges(sceneOf(grouped), loose, { ids: written.layer.ids, places: was }).raw), ids(loose), "one undo puts the order back");
  assert.equal(groupChanges(loose, ["a", "b"], null).layer, null, "elements already together keep their place");

  const outer = after(grouped, groupChanges(grouped, ["a", "c", "d"], null));
  const g2 = outer.find((el) => el.id === "d").groupIds[0];
  assert.deepEqual(groupsIn(outer).a, [g, g2], "grouping a group nests it, the new group outermost");
  assert.deepEqual(groupsIn(outer)["a-label"], [g, g2], "labels too");

  const undone = after(outer, ungroupChanges(outer, ["a", "c", "d"], null));
  assert.deepEqual(groupsIn(undone), groupsIn(grouped), "Ungroup takes off only the outermost group");
  const flat = after(undone, ungroupChanges(undone, ["a", "c"], null));
  assert.deepEqual([groupsIn(flat).a, groupsIn(flat)["a-label"]], [[], []], "labels leave the group with their box");

  const withinRaw = [box("a", 0, ["o"]), box("b", 200, ["o"]), box("c", 400, ["o"])];
  const within = groupChanges(withinRaw, ["a", "b"], "o").changes[0].groupIds;
  assert.deepEqual([within.length, within[1]], [2, "o"], "a group made inside an entered group stays inside it");
}
{
  const raw = [box("a", 0, ["g"]), box("b", 200, ["g"]), box("c", 400)];
  assert.equal(canGroup(raw.slice(0, 2), null), false, "a group cannot be grouped again by itself");
  assert.deepEqual(groupChanges(raw, ["a", "b"], null), { changes: [], layer: null }, "so the shortcut writes nothing");
  assert.equal(canGroup(raw, null), true, "with another element it can");
  const names = (selected, now) => menuItems("element", selected, true, now).filter((item) => item !== SEPARATOR).map((item) => item.label).filter((name) => /roup/.test(name));
  assert.deepEqual(names(raw.slice(2)), [], "one element shows neither item");
  assert.deepEqual(names(raw.slice(0, 2)), ["Ungroup selection"], "a group shows Ungroup");
  assert.deepEqual(names(raw), ["Group selection", "Ungroup selection"], "a group and an element show both");
  assert.deepEqual(names(raw.slice(0, 2), { editing: "g" }), ["Group selection"], "inside a group, its members can be grouped");
  const key = (k, modifiers) => keyItem({ key: k, modifiers: { control: false, platform: false, alt: false, shift: false, ...modifiers } }, true);
  assert.deepEqual([key("g", { platform: true }), key("G", { platform: true, shift: true })], ["group", "ungroup"], "Cmd+G groups and Cmd+Shift+G ungroups");
}
{
  const raw = [box("a", 0, ["g"]), box("b", 200, ["g"]), box("c", 400)];
  const copy = duplicateChanges(raw, ["a", "b"]);
  const [a2, b2] = copy.selected;
  assert.deepEqual(ids(after(raw, copy)), ["a", "b", a2, b2, "c"], "Duplicate puts the copy of a group after the whole group");
  assert.notEqual(copy.changes[0].groupIds[0], "g", "in a group of its own");
  assert.deepEqual(duplicateChanges(raw, ["a"], "g").changes[0].groupIds, ["g"], "a copy made inside a group stays in it");
}
{
  const raw = [box("a", 0), box("b", 200, ["g"]), box("c", 400, ["g"]), box("d", 600)];
  const order = (selected, move, editing) => ids(moveLayers(raw, selected, move, editing)).join("");
  assert.equal(order(["a"], "forward"), "bcad", "a step forward passes a whole group");
  assert.equal(order(["d"], "backward"), "adbc", "as does a step backward");
  assert.equal(order(["b", "c"], "forward"), "adbc", "a selected group steps as one");
  assert.deepEqual([order(["b"], "front", "g"), order(["c"], "back", "g")], ["acbd", "acbd"], "inside a group, front and back stop at its ends");
  assert.equal(order(["c"], "forward", "g"), "abcd", "and a step does not leave it");
  assert.equal(layerChanges(raw, ["c"], "forward", "g").length, 0, "so nothing is written");
}
{
  const container = { ...box("a", 0, ["g"]), boundElements: null };
  const added = setLabel([container], container, "hi", DEFAULT_STYLE)[0];
  assert.deepEqual(added.groupIds, ["g"], "a new label joins its container's group");
  assert.deepEqual(sorted(erasedAlong(nested, { x: 50, y: 30 }, { x: 50, y: 30 }, 1)), ["a", "b", "c"], "the eraser takes a group whole");
}
console.log("group ok");
