// Resizing the open comment card by its bottom-right grip (card.js draws it). The size lives in pane.card.box, so closing or opening another card starts at the default again.

const MIN_W = 260;
const MIN_H = 160;
const PANE_MARGIN = 32;
const EDGE_GAP = 16;

/** The card's box after the grip moved from one point to another: the top-left stays, the size follows the pointer, between the minimum and the pane's room (less than the pane minus its margin, and never past its right and bottom edges). The minimum wins in a pane too small for it. */
export function resizedBox(box, { from, to }, pane) {
  const fit = (size, min, room) => Math.max(min, Math.min(size, room));
  const width = fit(box.width + to.x - from.x, MIN_W, Math.min(pane.width - PANE_MARGIN, pane.width - box.x - EDGE_GAP));
  const height = fit(box.height + to.y - from.y, MIN_H, Math.min(pane.height - PANE_MARGIN, pane.height - box.y - EDGE_GAP));
  return { x: box.x, y: box.y, width, height };
}

/** A press on the grip: the card's box as drawn now is what the drag changes. @param {{ x: number, y: number }} at the pointer in layout px */
export function startCardResize(pane, box, at) {
  pane.cardResize = { start: box, from: at };
}

/** True while the grip is held: the card follows the pointer. */
export function dragCardResize(pane, at, cx) {
  const g = pane.cardResize;
  if (!g || !pane.card || !pane.size) return false;
  pane.card = { ...pane.card, box: resizedBox(g.start, { from: g.from, to: at }, pane.size) };
  cx.notify();
  return true;
}

export const endCardResize = (pane) => { pane.cardResize = null; };
