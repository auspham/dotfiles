import assert from "node:assert/strict";
import { emptyHistory, recordEdit, stepChanges, afterUndo, afterRedo, historyKey, HISTORY_LIMIT } from "../history.js";
import { mergeElements } from "../write.js";
import { moveElements, deleteElements, styleChanges } from "../edit.js";
import { layerChanges } from "../order.js";

const rect = (id, x, extra = {}) => ({ id, type: "rectangle", x, y: 0, width: 50, height: 30, version: 1, versionNonce: 1, ...extra });

// The file as an array and the pane's history, written the way DesignFile does: every write through mergeElements.
function pane(elements) {
  const p = { file: elements, history: emptyHistory() };
  const write = (changes, layer = null) => {
    const { elements: next, ...result } = mergeElements(p.file, changes, 1, layer);
    p.file = next;
    return result;
  };
  p.edit = (changes, layer = null) => { p.history = recordEdit(p.history, write(changes, layer)); };
  p.undo = () => {
    const { changes, layer } = stepChanges(p.history.undo.at(-1));
    const result = write(changes, layer);
    p.history = afterUndo(p.history, result);
    return result;
  };
  p.redo = () => {
    const { changes, layer } = stepChanges(p.history.redo.at(-1));
    const result = write(changes, layer);
    p.history = afterRedo(p.history, result);
    return result;
  };
  // Another writer, like the coordinator agent or ExcalidrawZ, bumping the version as Excalidraw does.
  p.other = (id, fields) => { p.file = p.file.map((e) => (e.id === id ? { ...e, ...fields, version: e.version + 1, versionNonce: 777 } : e)); };
  p.get = (id) => p.file.find((e) => e.id === id);
  p.order = () => p.file.map((e) => e.id);
  return p;
}

{
  const p = pane([]);
  p.edit([rect("a", 10)]);
  assert.equal(p.history.undo.length, 1, "a drawn element is one step");
  const undone = p.undo();
  assert.equal(p.get("a").isDeleted, true, "undoing a drawn element deletes it");
  assert.deepEqual(undone.applied, ["a"], "undo reports what it wrote back");
  p.redo();
  assert.equal(p.get("a").isDeleted, undefined, "redo brings the drawn element back");
  assert.equal(p.get("a").x, 10, "as it was drawn");
}
{
  const p = pane([rect("a", 0), rect("b", 100)]);
  p.edit(moveElements(p.file, ["a", "b"], 5, 7));
  p.edit(styleChanges(p.file, "a", { strokeColor: "#e03131" }));
  p.edit(deleteElements(p.file, ["b"]));
  p.undo();
  assert.equal(p.get("b").isDeleted, undefined, "undoing a delete brings the element back");
  p.undo();
  assert.equal(p.get("a").strokeColor, undefined, "undoing a property change restores the old value");
  p.undo();
  assert.deepEqual([p.get("a").x, p.get("b").x], [0, 100], "undoing a multi-move puts both back, after the pane's own later edits were undone");
  assert.equal(p.history.undo.length, 0, "every step was undone");
  p.redo();
  p.redo();
  assert.deepEqual([p.get("a").x, p.get("a").strokeColor], [5, "#e03131"], "redo replays the steps in order");
  assert.equal(p.history.redo.length, 1, "one step is left to redo");
  p.edit(moveElements(p.file, ["a"], 1, 0));
  assert.equal(p.history.redo.length, 0, "a new edit clears redo");
}
{
  const p = pane([rect("a", 0), rect("b", 100)]);
  p.edit(moveElements(p.file, ["a", "b"], 10, 0));
  p.other("a", { x: 999 });
  const undone = p.undo();
  assert.deepEqual([undone.applied, undone.kept], [["b"], ["a"]], "an element someone else changed since the step is skipped, the rest undone");
  assert.deepEqual([p.get("a").x, p.get("b").x], [999, 100], "the other writer's change stays");
  p.redo();
  assert.equal(p.get("a").x, 999, "redo leaves the skipped element alone too");
  assert.equal(p.get("b").x, 110, "and redoes the rest");
}
{
  // The pane edits a, another writer edits it, the pane edits it again: undoing both never brings back a copy older than the other writer's.
  const p = pane([rect("a", 0)]);
  p.edit(moveElements(p.file, ["a"], 10, 0));
  p.other("a", { y: 50 });
  p.edit(moveElements(p.file, ["a"], 10, 0));
  p.undo();
  assert.deepEqual([p.get("a").x, p.get("a").y], [10, 50], "the pane's last edit undoes onto the other writer's copy");
  const older = p.undo();
  assert.deepEqual(older.kept, ["a"], "the step before the other writer's change is skipped");
  assert.deepEqual([p.get("a").x, p.get("a").y], [10, 50], "and the other writer's change stays");
}
{
  const p = pane([rect("a", 0), rect("b", 0), rect("c", 0), rect("d", 0)]);
  p.edit(layerChanges(p.file, ["a"], "front"), { ids: ["a"], move: "front" });
  assert.deepEqual(p.order(), ["b", "c", "d", "a"], "the layer move is made");
  p.file = [...p.file, rect("e", 0)];
  p.undo();
  assert.deepEqual(p.order(), ["a", "b", "c", "d", "e"], "undoing a layer move puts the element back and leaves another writer's new element where it is");
  assert.equal(p.get("a").index, null, "and clears index for Excalidraw to fill in");
  p.redo();
  assert.deepEqual(p.order(), ["b", "c", "d", "a", "e"], "redo makes the move again");
}
{
  const label = { id: "t", type: "text", x: 0, y: 0, width: 10, height: 10, containerId: "box", version: 1, versionNonce: 1 };
  const p = pane([rect("x", 0), rect("box", 0, { boundElements: [{ type: "text", id: "t" }] }), label, rect("y", 0)]);
  p.edit(layerChanges(p.file, ["box"], "back"), { ids: ["box"], move: "back" });
  assert.deepEqual(p.order(), ["box", "t", "x", "y"], "a box goes back with its label");
  p.undo();
  assert.deepEqual(p.order(), ["x", "box", "t", "y"], "undo puts the box back with its label right after it");
}
{
  const p = pane([]);
  for (let i = 0; i < HISTORY_LIMIT + 5; i++) p.edit([rect(`r${i}`, i)]);
  assert.equal(p.history.undo.length, HISTORY_LIMIT, "history keeps only the newest steps");
  while (p.history.undo.length) p.undo();
  assert.equal(p.get("r5").isDeleted, true, "the oldest kept step is undone");
  assert.equal(p.get("r4").isDeleted, undefined, "steps past the cap are not");
}
{
  const p = pane([rect("a", 0, { version: 9, versionNonce: 1 })]);
  p.edit([rect("a", 5, { version: 3, versionNonce: 1 })]);
  assert.equal(p.history.undo.length, 0, "an edit that lost to the file's copy is no step");
}
{
  const key = (key, mods = {}) => ({ key, modifiers: { control: false, platform: false, shift: false, alt: false, ...mods } });
  assert.equal(historyKey(key("z", { platform: true }), "macos"), "undo", "Cmd+Z undoes");
  assert.equal(historyKey(key("z", { platform: true, shift: true }), "macos"), "redo", "Shift+Cmd+Z redoes");
  assert.equal(historyKey(key("z", { control: true }), "linux"), "undo", "Ctrl+Z undoes");
  assert.equal(historyKey(key("y", { control: true }), "windows"), "redo", "Ctrl+Y redoes on Windows, as in Excalidraw");
  assert.equal(historyKey(key("y", { control: true }), "macos"), null, "and only there");
  assert.equal(historyKey(key("z"), "macos"), null, "a plain z is not undo");
}
console.log("history ok");
