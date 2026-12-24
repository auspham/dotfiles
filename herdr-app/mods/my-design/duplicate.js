// Copies of elements with new ids, as Excalidraw's duplicateElements and fixDuplicatedBindingsAfterDuplication make them for Duplicate and Paste. Pure: no herdr imports, so node can test it.

import { newId } from "./build.js";
import { withoutThread } from "./threads.js";
import { pickedGroup } from "./group.js";

// Excalidraw's DEFAULT_GRID_SIZE / 2: how far Duplicate offsets the copies.
const DUPLICATE_OFFSET = 10;

const live = (el) => typeof el === "object" && el !== null && el.isDeleted !== true;
const randomInt = () => Math.floor(Math.random() * 2 ** 31);
const remap = (binding, ids) => (binding && ids.has(binding.elementId) ? { ...binding, elementId: ids.get(binding.elementId) } : null);

/**
 * Copies of the elements moved by dx, dy, each with a new id and seed and no index, for Excalidraw to fill in.
 * Labels, bound arrows, groups and frames point at the copies; a reference to an element left out is dropped, as Excalidraw drops it.
 * The entered group `editing` and those around it are kept, so a copy made inside a group stays in it.
 * @param {object[]} group raw elements @returns {{ copies: object[], ids: Map<string, string> }} the copies in the same order, and each original id's copy
 */
export function copyElements(group, dx, dy, editing = null) {
  const ids = new Map(group.map((el) => [el.id, newId()]));
  const groups = new Map();
  const groupId = (g) => groups.get(g) ?? groups.set(g, newId()).get(g);
  const regroup = (all) => all.map((g, i) => (all.includes(editing) && i >= all.indexOf(editing) ? g : groupId(g)));
  const copies = group.map((el) => ({
    ...el,
    id: ids.get(el.id), x: el.x + dx, y: el.y + dy, seed: randomInt(), version: 1, versionNonce: randomInt(), index: null,
    groupIds: regroup(el.groupIds ?? []),
    frameId: ids.get(el.frameId) ?? null,
    boundElements: el.boundElements ? el.boundElements.filter((b) => ids.has(b.id)).map((b) => ({ ...b, id: ids.get(b.id) })) : null,
    // A copy has no comment thread (threads.js).
    customData: withoutThread(el.customData),
    ...(el.containerId !== undefined && { containerId: ids.get(el.containerId) ?? null }),
    ...(el.startBinding !== undefined && { startBinding: remap(el.startBinding, ids) }),
    ...(el.endBinding !== undefined && { endBinding: remap(el.endBinding, ids) }),
  }));
  return { copies, ids };
}

/** The selected elements with their labels, in file order, as Excalidraw's getSelectedElements with includeBoundTextElement. */
export function withLabels(elements, selected) {
  return elements.filter((el) => live(el) && (selected.includes(el.id) || (el.containerId && selected.includes(el.containerId))));
}

/**
 * What Duplicate writes: a copy of each selected element and its label, 10 right and down, placed after its original or its group in the file as Excalidraw puts it.
 * @returns {{ changes: object[], layer: import("./order.js").Layer, selected: string[] }} the copies, where they go, and the copies to select
 */
export function duplicateChanges(elements, selected, editing = null) {
  const originals = withLabels(elements, selected);
  const { copies, ids } = copyElements(originals, DUPLICATE_OFFSET, DUPLICATE_OFFSET, editing);
  // A group, or a box with its label, is copied as one run after its last original.
  const unit = (el) => {
    const box = originals.find((o) => o.id === el.containerId) ?? el;
    return pickedGroup(box, editing) ?? box.id;
  };
  const places = {};
  for (const el of originals) {
    const run = originals.filter((o) => unit(o) === unit(el));
    const at = run.indexOf(el);
    places[ids.get(el.id)] = at ? ids.get(run[at - 1].id) : run.at(-1).id;
  }
  const picked = originals.filter((el) => selected.includes(el.id)).map((el) => ids.get(el.id));
  return { changes: copies, layer: { ids: copies.map((el) => el.id), places }, selected: picked };
}
