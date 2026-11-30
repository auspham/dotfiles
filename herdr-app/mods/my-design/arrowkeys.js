// What the arrow keys do with the selection, as in Excalidraw: Cmd or Ctrl adds flowchart nodes until it is let go, Alt moves to the next node, and otherwise they nudge.
// No herdr imports, so node can test it.

import { directionOf, newNodes, FLOWCHART_NODES } from "./flowchart.js";
import { nodeInDirection } from "./navigate.js";
import { moveElements } from "./edit.js";

// Excalidraw's ELEMENT_TRANSLATE_AMOUNT and ELEMENT_SHIFT_TRANSLATE_AMOUNT, in scene units.
const NUDGE = 1;
const SHIFT_NUDGE = 5;
const STEPS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/**
 * What an arrow key press asks for, or null for any other key, as App.flowchart's resolveKeyboardEventToOperation: Cmd or Ctrl without Shift adds nodes,
 * Alt with one element selected moves to the next node, and anything else nudges.
 * @param {import("gpui-kit").KeyEvent} e @param {number} selectedCount
 * @returns {{ kind: "create" | "navigate", direction: import("./flowchart.js").Direction } | { kind: "nudge", dx: number, dy: number } | null}
 */
export function arrowKeyAction(e, selectedCount) {
  const direction = directionOf(e.key);
  if (!direction) return null;
  const { control, platform, alt, shift } = e.modifiers;
  if ((control || platform) && !shift) return { kind: "create", direction };
  if (alt && selectedCount === 1) return { kind: "navigate", direction };
  const [x, y] = STEPS[direction], step = shift ? SHIFT_NUDGE : NUDGE;
  return { kind: "nudge", dx: x * step, dy: y * step };
}

/** The selection nudged, with labels and bound arrow ends following; a selected arrow bound to an unselected element stays, as Excalidraw's nudge leaves it. @param {object[]} elements raw */
export function nudgeChanges(elements, ids, dx, dy) {
  const boundOutside = (el) => el.type === "arrow" && [el.startBinding, el.endBinding].some((b) => b && !ids.includes(b.elementId));
  const moving = ids.filter((id) => { const el = elements.find((e) => e.id === id); return el && !boundOutside(el); });
  return moveElements(elements, moving, dx, dy);
}

/**
 * The pending nodes once Cmd or Ctrl+Arrow is pressed again, as FlowChartCreator.createNodes: the same direction adds one more, another starts over with one.
 * Null when the selection is not one rectangle, diamond or ellipse, which adds nothing.
 * @param {import("./main.js").default} pane @param {import("./flowchart.js").Direction} direction
 */
export function nextFlowchart(pane, direction) {
  const parent = pane.selected.length === 1 ? pane.scene.raw.find((el) => el.id === pane.selected[0]) : null;
  if (!parent || !FLOWCHART_NODES.includes(parent.type)) return pane.flowchart;
  const before = pane.flowchart?.direction === direction ? pane.flowchart : null;
  const cluster = { direction, count: (before?.count ?? 0) + 1, crossStart: before?.crossStart ?? null };
  return { ...cluster, ...newNodes(pane.scene.raw, parent, cluster) };
}

/** Does what an arrow key press asks. @param {import("./main.js").default} pane */
export function arrowKey(pane, action, cx) {
  if (action.kind === "create") pane.flowchart = nextFlowchart(pane, action.direction);
  else if (action.kind === "navigate") {
    const node = pane.scene.raw.find((el) => el.id === pane.selected[0]);
    const next = node ? nodeInDirection(pane.scene.raw, node, action.direction) : null;
    if (next) pane.selected = [next];
  }
  // Not while nodes are pending: they hold the selected node as it was, and adding them would undo the nudge.
  else if (!pane.flowchart) pane.doc.edit(nudgeChanges(pane.scene.raw, pane.selected, action.dx, action.dy), cx);
  cx.notify();
}

/** Letting go of Cmd and Ctrl adds the pending nodes in one write and selects the first, as Excalidraw does. @param {import("./main.js").default} pane @param {import("gpui-kit").Modifiers} modifiers */
export function releaseModifiers(pane, modifiers, cx) {
  if (!pane.flowchart || modifiers.control || modifiers.platform) return;
  pane.doc.edit(pane.flowchart.changes, cx);
  pane.selected = [pane.flowchart.first];
  pane.flowchart = null;
  cx.notify();
}
