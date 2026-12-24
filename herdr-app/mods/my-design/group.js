// Excalidraw's groups (packages/element/src/groups.ts and actionGroup.tsx). An element's groupIds list its groups innermost first; `editing` is the group a double-click went into, or null.
// Pure: no herdr imports, so node can test it.

import { newId } from "./build.js";

const groupsOf = (el) => el.groupIds ?? [];
const isLabel = (el) => el.type === "text" && Boolean(el.containerId);

// The element's groups inside the entered one; all of them when it is outside that one.
function inside(el, editing) {
  const at = groupsOf(el).indexOf(editing);
  return at < 0 ? groupsOf(el) : groupsOf(el).slice(0, at);
}

/** The group an element is picked as part of, or null: its outermost one inside the entered group. */
export const pickedGroup = (el, editing) => inside(el, editing).at(-1) ?? null;

export const isInGroup = (el, group) => groupsOf(el).includes(group);

/** The ids, and those of everything grouped with them, labels aside. @param {object[]} elements @param {string[]} ids @returns {string[]} */
export function withGroups(elements, ids, editing = null) {
  const groups = elements.filter((el) => ids.includes(el.id)).map((el) => pickedGroup(el, editing)).filter((group) => group !== null);
  const rest = elements.filter((el) => !ids.includes(el.id) && !isLabel(el) && groups.some((group) => isInGroup(el, group)));
  return [...ids, ...rest.map((el) => el.id)];
}

/** The groups selected as a whole: those two or more of the selected elements are picked as part of. */
export function selectedGroups(selected, editing) {
  const picked = selected.map((el) => pickedGroup(el, editing)).filter((group) => group !== null);
  return new Set(picked.filter((group, i) => picked.indexOf(group) !== i));
}

/** True for two or more elements not already in one group together. */
export const canGroup = (selected, editing) => selected.length >= 2 && !inside(selected[0], editing).some((group) => selected.every((el) => isInGroup(el, group)));

/** The group a double-click on the hit element goes into: the selected one it is part of, else null. */
export function enterGroup(elements, selected, hitId, editing) {
  const hit = elements.find((el) => el.id === hitId);
  const group = hit && selected.includes(hit.id) ? pickedGroup(hit, editing) : null;
  return selectedGroups(elements.filter((el) => selected.includes(el.id)), editing).has(group) ? group : null;
}

/** What Esc leaves: inside a group, that group selected whole one level out; else nothing selected. */
export function leaveGroup(elements, selected, editing) {
  const members = elements.filter((el) => isInGroup(el, editing) && !isLabel(el));
  if (!members.length) return { editingGroup: null, selected: [] };
  const from = selected.length ? selected : members.map((el) => el.id);
  const parent = members.map((el) => groupsOf(el)[groupsOf(el).indexOf(editing) + 1]).find(Boolean) ?? null;
  return { editingGroup: parent, selected: withGroups(elements, from, parent) };
}

// Where each member goes so the group is one run at its topmost member, as Excalidraw keeps a group; null when it already is one.
function gathered(elements, members) {
  const top = elements.indexOf(members.at(-1));
  if (top - elements.indexOf(members[0]) === members.length - 1) return null;
  const below = elements.slice(0, top).filter((el) => !members.includes(el)).at(-1)?.id ?? null;
  return { ids: members.map((el) => el.id), places: Object.fromEntries(members.map((el, i) => [el.id, i ? members[i - 1].id : below])) };
}

/** What Group writes: the selected elements and their labels in a new group, inside the entered one. No changes when they cannot be grouped. @param {object[]} elements raw @returns {{ changes: object[], layer: import("./order.js").Layer | null }} */
export function groupChanges(elements, selected, editing) {
  if (!canGroup(elements.filter((el) => selected.includes(el.id)), editing)) return { changes: [], layer: null };
  const members = elements.filter((el) => selected.includes(el.id) || selected.includes(el.containerId));
  const id = newId();
  const layer = gathered(elements, members);
  const changes = members.map((el) => {
    const groupIds = [...inside(el, editing), id, ...groupsOf(el).slice(inside(el, editing).length)];
    return { ...el, groupIds, ...(layer && { index: null }) };
  });
  return { changes, layer };
}

/** What Ungroup writes: the selected groups taken off every element in them, leaving the groups inside and around them. @param {object[]} elements raw */
export function ungroupChanges(elements, selected, editing) {
  const groups = selectedGroups(elements.filter((el) => selected.includes(el.id)), editing);
  const members = elements.filter((el) => groupsOf(el).some((group) => groups.has(group)));
  return { changes: members.map((el) => ({ ...el, groupIds: groupsOf(el).filter((group) => !groups.has(group)) })), layer: null };
}
