// Excalidraw's Layers actions: send to back, send backward, bring forward, bring to front. Excalidraw draws a file in array order and on load rewrites each `index` to fit it, so a move reorders the array and clears the moved elements' `index` for Excalidraw to fill in. Pure: no herdr imports, so node can test it.

/** @typedef {"back" | "backward" | "forward" | "front"} LayerMove */
/** @typedef {Record<string, string | null>} Places for each element, the id of the one right before it in the file's array, or null at the start */
/** @typedef {{ ids: string[], move: LayerMove } | { ids: string[], places: Places }} Layer a move of the selected elements, or an undo putting them back, done on the file's own array when it is written */

const live = (el) => typeof el === "object" && el !== null && el.isDeleted !== true;
const labelOf = (elements, el) => elements.find((e) => live(e) && e.type === "text" && e.containerId === el.id) ?? null;
const isLabelOf = (label, box) => live(label) && label.type === "text" && label.containerId === box.id;

// A label away from its box is stepped over like a deleted element: Excalidraw keeps each label right after its box, and would see it there.
function isStray(rest, i) {
  const el = rest[i];
  return el.type === "text" && Boolean(el.containerId) && rest[i - 1]?.id !== el.containerId && rest.some((e) => live(e) && e.id === el.containerId);
}
const steppable = (rest, i) => live(rest[i]) && !isStray(rest, i);

/** The slot in `rest` the moved elements go to, from slot k where they are now. A step passes one element, or a box with the label right after it, but never another of `ids`, so a run of selected elements steps as one. */
function targetSlot(rest, k, move, ids) {
  if (move === "back") return 0;
  if (move === "front") return rest.length;
  if (move === "forward") {
    let next = k;
    while (next < rest.length && !steppable(rest, next)) next++;
    if (next >= rest.length || ids.includes(rest[next].id)) return k;
    return isLabelOf(rest[next + 1], rest[next]) ? next + 2 : next + 1;
  }
  let prev = k - 1;
  while (prev >= 0 && !steppable(rest, prev)) prev--;
  if (prev < 0) return k;
  const passed = prev > 0 && isLabelOf(rest[prev], rest[prev - 1]) ? prev - 1 : prev;
  return ids.includes(rest[passed].id) ? k : passed;
}

/**
 * The elements reordered by a move of the selected elements, each with its label right after it as Excalidraw keeps it, keeping their order. The same array when nothing moves.
 * @param {unknown[]} elements @param {string[]} ids @param {LayerMove} move
 */
export function moveLayers(elements, ids, move) {
  const selected = elements.filter((e) => live(e) && ids.includes(e.id));
  // Each goes in turn, the one nearest where they are going first, so it is out of the way of the next.
  const queue = move === "front" || move === "backward" ? selected : [...selected].reverse();
  let moved = elements;
  for (const el of queue) moved = moveOne(moved, el, move, ids);
  return moved.every((e, i) => e === elements[i]) ? elements : moved;
}

function moveOne(elements, el, move, ids) {
  const moving = [el, labelOf(elements, el)].filter((e) => e !== null);
  const rest = elements.filter((e) => !moving.includes(e));
  const k = elements.slice(0, elements.indexOf(el)).filter((e) => !moving.includes(e)).length;
  const at = targetSlot(rest, k, move, ids);
  return [...rest.slice(0, at), ...moving, ...rest.slice(at)];
}

/** The changes a move makes: the selected elements and their labels with `index` cleared, or none when nothing would move. */
export function layerChanges(elements, ids, move) {
  if (moveLayers(elements, ids, move) === elements) return [];
  const selected = elements.filter((e) => live(e) && ids.includes(e.id));
  return selected.flatMap((el) => [el, labelOf(elements, el)]).filter((e) => e !== null).map((e) => ({ ...e, index: null }));
}

const idOf = (el) => (typeof el === "object" && el !== null ? el.id : undefined);

/** Where each of ids is in the array: the id of the element right before it, deleted or not, or null at the start. */
export function placesOf(elements, ids) {
  const places = {};
  elements.forEach((el, i) => { if (ids.includes(idOf(el))) places[idOf(el)] = i > 0 ? idOf(elements[i - 1]) ?? null : null; });
  return places;
}

/**
 * The elements with each of ids put back right after the element `places` names, as undoing a layer move does: everything else keeps its order, so others' changes since stay where they are.
 * One whose named element is gone from the file stays where it is.
 * @param {unknown[]} elements @param {string[]} ids @param {Places} places
 */
export function restorePlaces(elements, ids, places) {
  const placed = ids.filter((id) => id in places && (places[id] === null || elements.some((e) => idOf(e) === places[id])));
  let out = elements.filter((e) => !placed.includes(idOf(e)));
  let pending = placed;
  while (pending.length) {
    // One whose named element is already back goes first, so a label goes after its box.
    const id = pending.find((p) => !pending.includes(places[p])) ?? pending[0];
    const at = places[id] === null ? 0 : out.findIndex((e) => idOf(e) === places[id]) + 1;
    out = [...out.slice(0, at), elements.find((e) => idOf(e) === id), ...out.slice(at)];
    pending = pending.filter((p) => p !== id);
  }
  return out;
}
