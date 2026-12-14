import assert from "node:assert/strict";
import { shortId } from "../ids.js";

assert.equal(shortId("t71"), "t71", "a local address is shown as it is");
assert.equal(shortId("vps/t71"), "t71", "a remote address drops the machine");
