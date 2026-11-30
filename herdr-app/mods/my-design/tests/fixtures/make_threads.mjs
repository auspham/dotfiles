// Writes threads.excalidraw: made-up comment threads as the pane's Send and hdesign answer write them, one answered, one waiting and one resolved, to check with `excalidraw render threads.excalidraw`.
// Expected: "Queue", "Cache" and the arrow between them, drawn as plain elements with no extra text: threads live in customData, which Excalidraw ignores. The pane shows a pin with 2 on Queue and one with 1 on the arrow, and none on Cache.
// Run: node herdr-app/mods/my-design/tests/fixtures/make_threads.mjs herdr-app/mods/my-design/tests/fixtures/threads.excalidraw
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { newRectangle, DEFAULT_STYLE } from "../../build.js";
import { createArrow, centre } from "../../arrows.js";
import { enterEditor, editChanges } from "../../editing.js";
import { withPost, withResolved, pinsFor } from "../../threads.js";
import { parseScene } from "../../scene.js";
import { writeElements } from "../../write.js";

let text = JSON.stringify({ type: "excalidraw", version: 2, source: "my-design test", elements: [], appState: { viewBackgroundColor: "#ffffff" }, files: {} });
const io = { readTextFile: async () => text, writeTextFile: async (_path, next) => { text = next; } };
const raw = () => parseScene(text).scene.raw;
const find = (id) => raw().find((el) => el.id === id);
const edit = async (changes) => writeElements("/threads.excalidraw", changes, io);

const queue = newRectangle({ x: 0, y: 0, width: 160, height: 80 }, DEFAULT_STYLE);
const cache = newRectangle({ x: 0, y: 300, width: 160, height: 80 }, DEFAULT_STYLE);
await edit([queue, cache]);
for (const [box, words] of [[queue, "Queue"], [cache, "Cache"]]) await edit(editChanges(raw(), enterEditor(raw(), box.id, DEFAULT_STYLE), words));
const [flow] = createArrow(raw(), centre(queue), centre(cache), DEFAULT_STYLE);
await edit([flow]);

const post = async (id, by, words) => edit([withPost(find(id), { by, text: words, at: Date.UTC(2026, 10, 30) })]);
await post(queue.id, "user", "Why a queue here?");
await post(queue.id, "coordinator", "To absorb bursts from the API.");
await post(flow.id, "user", "Sync or async?");
await post(cache.id, "user", "Drop this?");
await edit([withResolved(find(cache.id))]);

assert.deepEqual(pinsFor(raw(), { x: 0, y: 0, zoom: 1 }).map((p) => [p.id, p.count]), [[queue.id, 2], [flow.id, 1]], "open threads show pins with their post counts, a resolved one none");
assert.equal(raw().filter((el) => el.type === "text").length, 2, "threads add no text elements: only the two labels");

writeFileSync(process.argv[2], text);
console.log(`wrote ${process.argv[2]}`);
