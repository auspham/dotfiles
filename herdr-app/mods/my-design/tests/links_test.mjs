import assert from "node:assert/strict";
import { linksOf, linksOfAll, withLinks } from "../links.js";
import { menuItems } from "../menu.js";

const box = { id: "a", type: "rectangle", locked: false };
const linked = (id, code) => ({ ...box, id, customData: { thread: { id: "t", resolved: false, posts: [] }, code } });
const labels = (selected) => menuItems("element", selected, true, false).filter((item) => item !== "separator").map((item) => item.label);

assert.deepEqual(linksOf(linked("a", ["/r/a.go", "/r/b.go:12"])), ["/r/a.go", "/r/b.go:12"], "keeps paths with and without a line");
assert.deepEqual(linksOf(linked("a", ["/r/a.go", "rel.go", "/r/b.go:x", 7, null, "/r/c.go:0", ""])), ["/r/a.go"], "drops malformed entries");
assert.deepEqual([linksOf(linked("a", "/r/a.go")), linksOf(box), linksOf(null), linksOf({ customData: [] })], [[], [], [], []], "an element with no list has no links");
assert.deepEqual(linksOfAll([linked("a", ["/r/a.go", "/r/b.go"]), linked("b", ["/r/b.go", "/r/c.go"])]), ["/r/a.go", "/r/b.go", "/r/c.go"], "several elements give their links once each");
assert.equal(withLinks(linked("a", ["/r/old.go"]), ["/r/new.go"]).customData.thread.id, "t", "setting links keeps the thread");
assert.deepEqual(linksOf(withLinks(box, ["/r/a.go:3"])), ["/r/a.go:3"], "setting links works on an element with no customData");

assert.equal(labels([box])[0], "Cut", "the menu has no Open in Zed without links");
assert.equal(labels([linked("a", ["bad"])]).includes("Open in Zed"), false, "malformed links do not show it");
assert.deepEqual(labels([linked("a", ["/r/a.go"])]).slice(0, 2), ["Open in Zed", "Cut"], "with a link it is first, before Cut");
assert.equal(labels([box, linked("b", ["/r/a.go"])])[0], "Open in Zed", "with several selected one linked element is enough");
console.log("links_test ok");
