import assert from "node:assert/strict";
import { writeElements, mergeElements, carryOn, remember } from "../write.js";

const rect = (id, version, versionNonce, extra = {}) => ({ id, type: "rectangle", x: 0, y: 0, version, versionNonce, ...extra });
const doc = (elements) => JSON.stringify({ type: "excalidraw", version: 2, source: "test", elements, appState: { viewBackgroundColor: "#fff" }, files: {} });

/** A file that, like writeTextFile, refuses a write whose expected text is no longer what is on disk. `beforeWrite` lets a second writer edit it between our read and write. */
function fakeFile(text, beforeWrite = () => {}) {
  const file = { text, reads: 0, writes: 0 };
  file.io = {
    readTextFile: async () => { file.reads++; return file.text; },
    writeTextFile: async (_path, next, expected) => {
      beforeWrite(file);
      if (expected !== file.text) throw new Error("stale snapshot");
      file.text = next; file.writes++;
    },
  };
  return file;
}
const elementsOf = (file) => JSON.parse(file.text).elements;

{
  const file = fakeFile(doc([rect("a", 3, 50, { custom: 1 }), rect("b", 1, 1)]));
  const result = await writeElements("/d.excalidraw", [rect("a", 3, 50, { x: 40, custom: 1 })], file.io);
  const [a, b] = elementsOf(file);
  assert.deepEqual([result.applied, result.kept], [["a"], []], "an edit of the file's current copy is written");
  assert.deepEqual([a.x, a.version, a.custom], [40, 4, 1], "the written element has the edit, version + 1 and its other fields");
  assert.notEqual(a.versionNonce, 50, "the written element gets a new versionNonce");
  assert.ok(Number.isInteger(a.versionNonce) && a.updated > 0, "versionNonce is an integer and updated a time");
  assert.deepEqual(b, rect("b", 1, 1), "elements that did not change are written as they were");
  assert.deepEqual(JSON.parse(file.text).appState, { viewBackgroundColor: "#fff" }, "appState and the rest of the file are kept");
}
{
  const file = fakeFile(doc([rect("a", 5, 9, { x: 99 })]));
  const result = await writeElements("/d.excalidraw", [rect("a", 3, 50, { x: 40 })], file.io);
  assert.deepEqual([result.applied, result.kept, result.pairs], [[], ["a"], []], "an edit based on an older copy loses to the file's newer version");
  assert.equal(elementsOf(file)[0].x, 99, "the newer edit in the file stays");
}
{
  const merged = mergeElements([rect("a", 4, 10)], [rect("a", 4, 20), rect("new", 1, 1)], 7);
  assert.deepEqual(merged.kept, ["a"], "on equal versions the lower versionNonce wins, as in Excalidraw");
  assert.equal(merged.elements[1].id, "new", "an element the file does not have is added at the end");
  assert.equal(mergeElements([rect("a", 4, 30)], [rect("a", 4, 20)], 7).applied[0], "a", "on equal versions our lower versionNonce wins");
}
{
  let raced = false;
  const file = fakeFile(doc([rect("a", 1, 1), rect("b", 1, 1)]), (f) => {
    if (raced) return;
    raced = true;
    f.text = doc([rect("a", 1, 1), rect("b", 2, 7, { x: 77 })]);
  });
  const result = await writeElements("/d.excalidraw", [rect("a", 1, 1, { x: 10 })], file.io);
  const [a, b] = elementsOf(file);
  assert.deepEqual([file.reads, file.writes], [2, 1], "a stale snapshot reads the file again and writes once");
  assert.deepEqual([result.applied, a.x, b.x, b.version], [["a"], 10, 77, 2], "the retry merges onto the other writer's edit instead of clobbering it");
}
{
  const file = fakeFile(doc([rect("a", 1, 1)]), (f) => { f.text += " "; });
  await assert.rejects(writeElements("/d.excalidraw", [rect("a", 1, 1)], file.io), /stale/, "a second stale snapshot gives up with the error");
  assert.equal(file.reads, 2, "it retries only once");
}
await assert.rejects(writeElements("/gone", [rect("a", 1, 1)], fakeFile(null).io), /does not exist/, "a missing file is not created");
await assert.rejects(writeElements("/bad", [rect("a", 1, 1)], fakeFile("{").io), SyntaxError, "a broken file is not overwritten");
{
  // Two nudges made from the same copy, the second before the first was read back, as a held arrow key does.
  const file = fakeFile(doc([rect("a", 1, 1)]));
  const lost = await writeElements("/d.excalidraw", [rect("a", 1, 1, { x: 1 })], file.io);
  assert.deepEqual((await writeElements("/d.excalidraw", [rect("a", 1, 1, { x: 2 })], file.io)).kept, ["a"], "without carrying on, a second edit from the same copy loses to the pane's own first write");
  assert.equal(lost.applied.length, 1);
}
{
  const file = fakeFile(doc([rect("a", 1, 1)]));
  const written = new Map();
  for (const x of [1, 2, 3]) {
    const changes = carryOn([rect("a", 1, 1, { x })], written);
    remember(written, changes, await writeElements("/d.excalidraw", changes, file.io));
  }
  assert.deepEqual([elementsOf(file)[0].x, elementsOf(file)[0].version], [3, 4], "edits made from a copy the pane has since written carry on to its newest write and are all written");
}
{
  const file = fakeFile(doc([rect("a", 1, 1)]));
  const written = new Map();
  const first = carryOn([rect("a", 1, 1, { x: 1 })], written);
  remember(written, first, await writeElements("/d.excalidraw", first, file.io));
  const theirs = { ...elementsOf(file)[0], x: 50, version: 9 };
  file.text = doc([theirs]);
  const result = await writeElements("/d.excalidraw", carryOn([rect("a", 1, 1, { x: 2 })], written), file.io);
  assert.deepEqual([result.kept, elementsOf(file)[0].x], [["a"], 50], "a copy someone else changed since the pane's write still wins over a carried-on edit");
}
console.log("write ok");
