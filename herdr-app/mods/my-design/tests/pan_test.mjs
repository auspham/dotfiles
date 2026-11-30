import assert from "node:assert/strict";
import { grabPan, heldButton } from "../view.js";

{
  const pan = grabPan({ x: 10, y: 20 }, "middle");
  assert.deepEqual(pan, { x: 10, y: 20, button: "middle" }, "a middle press grabs a pan at the press, owned by the middle button");
  assert.equal(heldButton(pan), "middle", "a move with the middle button held keeps the middle pan going");
  assert.notEqual(heldButton(pan), "left", "a move with only the left button held ends a middle pan");
}
assert.equal(heldButton(grabPan({ x: 0, y: 0 }, "left")), "left", "a Hand or Space pan is held by the left button, as before");
assert.equal(heldButton(null), "left", "with no pan, a draw, move or selection box still needs the left button held");
console.log("pan ok");
