// Which elements Selection picks: a click, Shift-click, a box dragged over empty canvas and Cmd or Ctrl+A, as Excalidraw's handleSelectionOnPointerDown and pointer up do; and the style a selection shares, for the panel. Pure: no herdr imports, so node can test it.

import { hitAll, hitEvery, pickHit } from "./hit.js";
import { elementBounds, sceneBounds } from "./bounds.js";
import { withGroups, isInGroup } from "./group.js";

/**
 * What a press with Selection did: the selection right after it, the topmost element under it, whether the press added that element, whether Shift was held,
 * and whether a drag from here moves the selection or draws a box, and the entered group it leaves (group.js).
 * @typedef {{ selected: string[], editing: string | null, hit: string | null, added: boolean, shift: boolean, kind: "move" | "box" }} Press
 */

// How far outside the box around several selected elements a press still lands in it, in screen px.
const TOLERANCE_PX = 8;
// A label goes with its container and is never picked by itself; locked elements are left alone, as in Excalidraw.
const pickable = (el) => !el.locked && !(el.type === "text" && el.containerId);

/** Every element Cmd or Ctrl+A selects. @param {import("./scene.js").Element[]} elements */
export const selectAll = (elements) => withGroups(elements, elements.filter(pickable).map((el) => el.id));

/** What is selected once undo or redo wrote back `ids`: those still in the drawing, a label standing for its box; the selection as it was when nothing was written. */
export function selectWritten(elements, ids, selected) {
  if (!ids.length) return selected;
  const wanted = elements.filter((el) => ids.includes(el.id)).map((el) => (el.type === "text" && el.containerId ? el.containerId : el.id));
  return withGroups(elements, selectAll(elements).filter((id) => wanted.includes(id)));
}

/** The selection ids that are still in the drawing, so a reload that removed one drops it. */
export const stillThere = (elements, selected) => selected.filter((id) => elements.some((el) => el.id === id));

/**
 * What a press with Selection selects. A press on a selected element, or inside the box around two or more, keeps the selection to move it;
 * one on another element selects it with its group (Shift adds it); one on empty canvas clears the selection (Shift keeps it) and starts a box.
 * A press on an element outside the entered group, or on empty canvas without Shift, leaves that group.
 * @param {import("./scene.js").Element[]} elements @param {string[]} selected @param {{ point: { x: number, y: number }, zoom: number, shift: boolean, editing?: string | null }} at @returns {Press}
 */
export function pressSelection(elements, selected, { point, zoom, shift, editing = null }) {
  const under = hitAll(elements, point, zoom, selected);
  const hit = pickHit(elements, under, point, zoom);
  const kept = under.some((id) => selected.includes(id)) || inCommonBox(elements, selected, point, zoom);
  // A press on an element stays in the entered group when the element is in it, one on none when it keeps the selection or adds to it.
  const staysInGroup = hit ? isInGroup(elements.find((el) => el.id === hit), editing) : kept || shift;
  const within = staysInGroup ? editing : null;
  if (kept) return { selected, editing: within, hit, added: false, shift, kind: "move" };
  const before = shift && within === editing ? selected : [];
  if (!hit) return { selected: before, editing: within, hit, added: false, shift, kind: "box" };
  return { selected: [...before, ...withGroups(elements, [hit], within)], editing: within, hit, added: true, shift, kind: "move" };
}

/**
 * What a right-click opens its menu on, as Excalidraw's openContextMenu decides: the element under it, preferring a selected one and taking locked ones too, so a locked element can be unlocked.
 * An element not already selected becomes the selection, with its group; a press in the box around two or more selected keeps them. Else it is the canvas menu, and the selection stays.
 * @param {{ point: { x: number, y: number }, zoom: number, editing?: string | null }} at
 * @returns {{ kind: "element" | "canvas", hit: string | null, selected: string[], editing: string | null }}
 */
export function rightClickSelection(elements, selected, { point, zoom, editing = null }) {
  const under = hitEvery(elements, point, zoom, selected);
  const hit = under.find((id) => selected.includes(id)) ?? pickHit(elements, under, point, zoom);
  if (!hit) return { kind: inCommonBox(elements, selected, point, zoom) ? "element" : "canvas", hit: null, selected, editing };
  const within = isInGroup(elements.find((el) => el.id === hit), editing) ? editing : null;
  return { kind: "element", hit, selected: selected.includes(hit) ? selected : withGroups(elements, [hit], within), editing: within };
}

/** The selection once a press that did not drag is let go: Shift-click takes off an element, with its group, that the press did not just add, a plain click keeps only what it hit, and a click on empty space in the box around several clears it. @param {Press} press */
export function clickSelection(elements, selected, press) {
  if (!press.hit) return press.kind === "move" ? [] : selected;
  if (press.added) return selected;
  const unit = withGroups(elements, [press.hit], press.editing);
  if (!press.shift) return unit;
  return selected.includes(press.hit) ? selected.filter((id) => !unit.includes(id)) : [...selected, ...unit];
}

/** What a box dragged from a to b selects: every element wholly inside it, a group only when all of it is, as Excalidraw's getElementsWithinSelection; added to what the press kept. @param {Press} press */
export function boxSelection(elements, press, a, b) {
  const x1 = Math.min(a.x, b.x), y1 = Math.min(a.y, b.y), x2 = Math.max(a.x, b.x), y2 = Math.max(a.y, b.y);
  const inside = elements.filter((el) => {
    const e = elementBounds(el);
    return pickable(el) && e.x >= x1 && e.y >= y1 && e.x + e.width <= x2 && e.y + e.height <= y2;
  });
  // By the outermost group, entered or not, as Excalidraw does.
  const cut = elements.filter((el) => pickable(el) && !inside.includes(el)).map((el) => el.groupIds.at(-1));
  const whole = inside.filter((el) => !el.groupIds.length || !cut.includes(el.groupIds.at(-1))).map((el) => el.id);
  return withGroups(elements, [...press.selected, ...whole.filter((id) => !press.selected.includes(id))], press.editing);
}

/** True when two or more are selected and the point is in the box around them all, give or take a click's tolerance. */
function inCommonBox(elements, selected, point, zoom) {
  if (selected.length < 2) return false;
  const box = sceneBounds(elements.filter((el) => selected.includes(el.id)));
  const t = TOLERANCE_PX / zoom;
  return box !== null && point.x > box.x - t && point.x < box.x + box.width + t && point.y > box.y - t && point.y < box.y + box.height + t;
}

/** The style the panel shows for an element, with Excalidraw's defaults for fields the file leaves out. */
function styleOf(el) {
  return {
    strokeColor: el.strokeColor ?? "#1e1e1e", backgroundColor: el.backgroundColor ?? "transparent", strokeWidth: el.strokeWidth ?? 2,
    strokeStyle: el.strokeStyle ?? "solid", edges: el.roundness ? "round" : "sharp", opacity: el.opacity ?? 100,
  };
}

/**
 * The style the panel shows for selected raw elements: each field they all share. Where they differ, colours and opacity show the next new element's (`style`)
 * and the rest show nothing picked, as Excalidraw's getFormValue does; edges are read from the elements other than arrows.
 * @param {object[]} elements the selected raw elements @param {import("./build.js").Style} style
 */
export function sharedStyle(elements, style) {
  const shared = (field, from) => {
    const values = new Set(from.map((el) => styleOf(el)[field]));
    return values.size === 1 ? [...values][0] : null;
  };
  return {
    strokeColor: shared("strokeColor", elements) ?? style.strokeColor, backgroundColor: shared("backgroundColor", elements) ?? style.backgroundColor,
    strokeWidth: shared("strokeWidth", elements), strokeStyle: shared("strokeStyle", elements),
    edges: shared("edges", elements.filter((el) => el.type !== "arrow")), opacity: shared("opacity", elements) ?? style.opacity,
  };
}
