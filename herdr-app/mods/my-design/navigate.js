// Alt+Arrow moves the selection to the node of its flowchart that looks next that way, as Excalidraw's FlowChartNavigator. Pure: no herdr imports, so node can test it.

import { connectedNodes } from "./flowchart.js";

// Near-ties (within 10%) go to a linked node, then the one more in line, then reading order.
const TIE_TOLERANCE = 0.1;
// How much farther a node off to the side counts: twice its forward distance at about 35 degrees.
const SIDEWAYS_WEIGHT = 1.5;

const isLinear = (el) => ["arrow", "line", "freedraw"].includes(el.type);

// A box along the direction (main) and across it (cross): start, end, size and centre of each.
function axes(el, horizontal) {
  const [mainStart, mainSize, crossStart, crossSize] = horizontal ? [el.x, el.width, el.y, el.height] : [el.y, el.height, el.x, el.width];
  return { mainSize, crossSize, main: mainStart + mainSize / 2, cross: crossStart + crossSize / 2 };
}

// How far each linked node counts that way, leaving out those whose centre is not past the node's edge.
function candidates(elements, node, direction) {
  const horizontal = direction === "left" || direction === "right", sign = direction === "right" || direction === "down" ? 1 : -1;
  const from = axes(node, horizontal);
  return connectedNodes(elements, node).flatMap((other) => {
    const to = axes(other, horizontal);
    // Between centres, less the room the bigger node has to slide toward the other within itself.
    const forward = (to.main - from.main) * sign - Math.abs(to.mainSize - from.mainSize) / 2;
    const sideways = Math.max(Math.abs(to.cross - from.cross) - Math.abs(to.crossSize - from.crossSize) / 2, 0);
    if (forward <= Math.min(to.mainSize, from.mainSize) / 2) return [];
    return [{ id: other.id, distance: forward + (SIDEWAYS_WEIGHT * sideways) ** 2 / forward, cross: to.cross, offset: Math.abs(to.cross - from.cross) }];
  });
}

/** The id of the node Alt+Arrow moves to from this one, or null when there is none that way. @param {object[]} elements raw @param {import("./flowchart.js").Direction} direction */
export function nodeInDirection(elements, node, direction) {
  if (isLinear(node)) return null;
  const found = candidates(elements, node, direction);
  if (!found.length) return null;
  const linkRank = (id) => {
    const linked = (from, to) => elements.some((el) => el.type === "arrow" && el.startBinding?.elementId === from && el.endBinding?.elementId === to);
    return linked(node.id, id) ? 0 : linked(id, node.id) ? 1 : 2;
  };
  const nearest = Math.min(...found.map((c) => c.distance));
  const tolerance = Math.max(nearest * TIE_TOLERANCE, 1);
  // Offsets within a pixel of each other tie (symmetric layouts), left to reading order.
  const byOffset = (a, b) => (Math.abs(a.offset - b.offset) > 1 ? a.offset - b.offset : 0);
  const order = (a, b) => linkRank(a.id) - linkRank(b.id) || byOffset(a, b) || a.cross - b.cross || a.distance - b.distance;
  return found.filter((c) => c.distance <= nearest + tolerance).sort(order)[0].id;
}
