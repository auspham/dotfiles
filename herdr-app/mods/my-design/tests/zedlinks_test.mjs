import assert from "node:assert/strict";
import { splitLink, linkFolder, groupByRoot } from "../zedlinks.js";

assert.deepEqual(splitLink("/r/a.ts:123"), { path: "/r/a.ts", line: 123 }, "a link with a line gives path and line");
assert.deepEqual(splitLink("/r/a.ts"), { path: "/r/a.ts" }, "a link without a line is just the path");
assert.deepEqual(splitLink("/r/a:b.ts:7"), { path: "/r/a:b.ts", line: 7 }, "only the trailing colon number is the line");
assert.equal(linkFolder("/r/src/a.ts:9"), "/r/src", "the folder drops the file and its line");
assert.equal(linkFolder("/a.ts"), "/", "a file at the top has the root folder");

const rootOf = (folder) => (folder.startsWith("/one") ? "/one" : folder);
assert.deepEqual(
  groupByRoot(["/one/x/a.ts:1", "/two/b.ts", "/one/y/c.ts"], rootOf),
  [{ root: "/one", links: ["/one/x/a.ts:1", "/one/y/c.ts"] }, { root: "/two", links: ["/two/b.ts"] }],
  "links sharing a root go together, in first-seen order",
);
assert.deepEqual(groupByRoot([], rootOf), [], "no links gives no groups");
