// The row of types Tab opens under the selection, drawn like Excalidraw's ConvertElementTypePopup: the type the selection shares is picked, and a click on another switches to it.

import { div } from "gpui-kit";
import { iconButton } from "./toolbar.js";
import { ui } from "./theme.js";
import { toScreen } from "./view.js";
import { sceneBounds } from "./bounds.js";
import { SHAPE_TYPES, LINEAR_TYPES, switchable, commonType } from "./convert.js";
import { openSwitch, switchTo } from "./switchkeys.js";

const ICON = { rectangle: "rectangle", diamond: "diamond", ellipse: "ellipse", line: "line", sharpArrow: "arrow-sharp", curvedArrow: "arrow-round", elbowArrow: "arrow-elbow" };
// The popup's place below the selection's bottom left corner (GAP_HORIZONTAL, and GAP_VERTICAL + 8 scaled by zoom), in px.
const LEFT_GAP = 8;
const BELOW_GAP = 18;

/** The row, or null while it is closed. @param {import("./main.js").default} pane */
export function drawSwitchRow(pane) {
  const memory = openSwitch(pane);
  if (!memory || !pane.view) return null;
  const { raw } = pane.scene;
  const box = sceneBounds(switchable(raw, pane.selected, memory.kind));
  const at = toScreen(pane.view, { x: box.x, y: box.y + box.height });
  const common = commonType(raw, pane.selected, memory.kind);
  const types = memory.kind === "shape" ? SHAPE_TYPES : LINEAR_TYPES;
  // Picking the type they already have does nothing, as in Excalidraw.
  const buttons = types.map((type) => iconButton(`switch-${type}`, ICON[type], type === common, (cx) => { if (type !== common) switchTo(pane, type, cx); }).tooltip(type));
  // A press between the buttons stays on the row too, so it never reaches the canvas.
  return div().id("switch-row").absolute().left(at.x - LEFT_GAP).top(at.y + BELOW_GAP * pane.view.zoom)
    .flex().gap(3).p(8).rounded(8).bg(ui().island).shadow_md()
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .children(buttons);
}
