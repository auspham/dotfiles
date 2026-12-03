import assert from "node:assert/strict";
import { wrapSpans } from "../comment_wrap.js";

// Widths and breaks read off the app's own wrapping in a narrow card (230 px of text, 28 columns) and a wide one.
// The space a line breaks at stays at its end, where it is not seen.
const lines = (s, w) => wrapSpans([{ s }], w).map((l) => l.map((sp) => sp.s).join("").trimEnd());
const NARROW = 230;

const reply = "It was not guaranteed, good catch, and it was worse than that: the test pool has 1 connection outside production (lib/knex defaultConnections), so the two claims queued on the pool and never reached the advisory lock at all. Fixed. The test now opens its own transaction";
assert.deepEqual(lines(reply, NARROW), [
  "It was not guaranteed, good", "catch, and it was worse", "than that: the test pool", "has 1 connection outside", "production (lib/knex",
  "defaultConnections), so the", "two claims queued on the", "pool and never reached the", "advisory lock at all.", "Fixed. The test now opens", "its own transaction",
], "a word moves to the next line when the space after it would run past the edge, as the app wraps it");

assert.deepEqual(lines("vitest.integration.config.ts sets VIP_PROGRESS_RULES_POSTGRES_POOL_MAX=5, the same way cashier does.", NARROW),
  ["vitest.integration.config.ts", " sets", "VIP_PROGRESS_RULES_POSTGRES_", "POOL_MAX=5, the same way", "cashier does."],
  "a token as wide as the line stays whole and leaves its space for the next line, and a longer token is cut at the last column that fits");

assert.deepEqual(lines('exposed as getUserMultiplierMethod ("get-user-multiplier") in', 44 * 8.125), ['exposed as getUserMultiplierMethod ("get-', 'user-multiplier") in'], "a line breaks after a hyphen when the rest of the token will not fit");
assert.deepEqual(lines("", NARROW), [""], "an empty line stays one empty line");
