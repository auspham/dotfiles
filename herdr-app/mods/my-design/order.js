// Excalidraw's Layers actions: send to back, send backward, bring forward, bring to front. Excalidraw draws a file in array order and on load rewrites each `index` to fit it, so a move reorders the array and clears the moved elements' `index` for Excalidraw to fill in. Pure: no herdr imports, so node can test it.

import { pickedGroup, isInGroup } from "./group.js";

/** @typedef {"back" | "backward" | "forward" | "front"} LayerMove */
/** @typedef {Record<string, string | null>} Places for each element, the id of the one right before it in the file's array, or null at the start */
/** @typedef {{ ids: string[], move: LayerMove, editing?: string | null } | { ids: string[], places: Places }} Layer a move of the selected elements, or an undo putting them back, done on the file's own array when it is written */

const live = (el) => typeof el === "object" && el !== null && el.isDeleted !== true;
const labelOf = (elements, el) => elements.find((e) => live(e) && e.type === "text" && e.containerId === el.id) ?? null;
const isLabelOf = (label, box) => live(label) && label.type === "text" && label.containerId === box.id;

// A label away from its box is stepped over like a deleted element: Excalidraw keeps each label right after its box, and would see it there.
function isStray(rest, i) {
  const el = rest[i];
  return el.type === "text" && Boolean(el.containerId) && rest[i - 1]?.id !== el.containerId && rest.some((e) => live(e) && e.id === el.containerId);
}
const steppable = (rest, i) => live(rest[i]) && !isStray(rest, i);

// The slot just past a group's last element, and the slot of its first.
const pastGroup = (rest, group) => rest.findLastIndex((e) => live(e) && isInGroup(e, group)) + 1;
const atGroup = (rest, group) => rest.findIndex((e) => live(e) && isInGroup(e, group));

/** The slot one step from slot k: past one element, a box with its label or a whole group, but never past another of `ids`, so a run of selected elements steps as one, nor out of the entered group. */
function stepSlot(rest, k, move, { ids, editing }) {
  const by = move === "forward" ? 1 : -1;
  let next = move === "forward" ? k : k - 1;
  while (next >= 0 && next < rest.length && !steppable(rest, next)) next += by;
  const neighbour = rest[next];
  if (!neighbour || ids.includes(neighbour.id) || (editing && !isInGroup(neighbour, editing))) return k;
  const group = pickedGroup(neighbour, editing);
  if (group) return move === "forward" ? pastGroup(rest, group) : atGroup(rest, group);
  if (move === "forward") return isLabelOf(rest[next + 1], neighbour) ? next + 2 : next + 1;
  return next > 0 && isLabelOf(neighbour, rest[next - 1]) ? next - 1 : next;
}

/** The slot in `rest` the moved elements go to, from slot k where they are now. To back and to front stop at the ends of the entered group. */
function targetSlot(rest, k, move, picked) {
  const { editing } = picked;
  if (move === "back") return editing ? atGroup(rest, editing) : 0;
  if (move === "front") return editing ? pastGroup(rest, editing) : rest.length;
  return stepSlot(rest, k, move, picked);
}

/**
 * The elements reordered by a move of the selected elements, each with its label right after it as Excalidraw keeps it, keeping their order. The same array when nothing moves.
 * @param {unknown[]} elements @param {string[]} ids @param {LayerMove} move @param {string | null} [editing]
 */
export function moveLayers(elements, ids, move, editing = null) {
  const selected = elements.filter((e) => live(e) && ids.includes(e.id));
  // Each goes in turn, the one nearest where they are going first, so it is out of the way of the next.
  const queue = move === "front" || move === "backward" ? selected : [...selected].reverse();
  let moved = elements;
  for (const el of queue) moved = moveOne(moved, el, move, { ids, editing });
  return moved.every((e, i) => e === elements[i]) ? elements : moved;
}

function moveOne(elements, el, move, { ids, editing }) {
  const moving = [el, labelOf(elements, el)].filter((e) => e !== null);
  const rest = elements.filter((e) => !moving.includes(e));
  const k = elements.slice(0, elements.indexOf(el)).filter((e) => !moving.includes(e)).length;
  // Only an element of the entered group is kept inside it.
  const at = targetSlot(rest, k, move, { ids, editing: editing && isInGroup(el, editing) ? editing : null });
  return [...rest.slice(0, at), ...moving, ...rest.slice(at)];
}

/** The changes a move makes: the selected elements and their labels with `index` cleared, or none when nothing would move. */
export function layerChanges(elements, ids, move, editing = null) {
  if (moveLayers(elements, ids, move, editing) === elements) return [];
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
