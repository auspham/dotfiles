// Which elements Selection picks: a click, Shift-click, a box dragged over empty canvas and Cmd or Ctrl+A, as Excalidraw's handleSelectionOnPointerDown and pointer up do; and the style a selection shares, for the panel. Pure: no herdr imports, so node can test it.

import { hitAll, hitEvery, pickHit } from "./hit.js";
import { elementBounds, sceneBounds } from "./bounds.js";

/**
 * What a press with Selection did: the selection right after it, the topmost element under it, whether the press added that element, whether Shift was held,
 * and whether a drag from here moves the selection or draws a box.
 * @typedef {{ selected: string[], hit: string | null, added: boolean, shift: boolean, kind: "move" | "box" }} Press
 */

// How far outside the box around several selected elements a press still lands in it, in screen px.
const TOLERANCE_PX = 8;
// A label goes with its container and is never picked by itself; locked elements are left alone, as in Excalidraw.
const pickable = (el) => !el.locked && !(el.type === "text" && el.containerId);

/** Every element Cmd or Ctrl+A selects. @param {import("./scene.js").Element[]} elements */
export const selectAll = (elements) => elements.filter(pickable).map((el) => el.id);

/** What is selected once undo or redo wrote back `ids`: those still in the drawing, a label standing for its box; the selection as it was when nothing was written. */
export function selectWritten(elements, ids, selected) {
  if (!ids.length) return selected;
  const wanted = elements.filter((el) => ids.includes(el.id)).map((el) => (el.type === "text" && el.containerId ? el.containerId : el.id));
  return selectAll(elements).filter((id) => wanted.includes(id));
}

/** The selection ids that are still in the drawing, so a reload that removed one drops it. */
export const stillThere = (elements, selected) => selected.filter((id) => elements.some((el) => el.id === id));

/**
 * What a press with Selection selects. A press on a selected element, or inside the box around two or more, keeps the selection to move it;
 * one on another element selects it (Shift adds it); one on empty canvas clears the selection (Shift keeps it) and starts a box.
 * @param {import("./scene.js").Element[]} elements @param {string[]} selected @param {{ point: { x: number, y: number }, zoom: number, shift: boolean }} at @returns {Press}
 */
export function pressSelection(elements, selected, { point, zoom, shift }) {
  const under = hitAll(elements, point, zoom, selected);
  const hit = pickHit(elements, under, point, zoom);
  if (under.some((id) => selected.includes(id)) || inCommonBox(elements, selected, point, zoom)) return { selected, hit, added: false, shift, kind: "move" };
  if (!hit) return { selected: shift ? selected : [], hit, added: false, shift, kind: "box" };
  return { selected: shift ? [...selected, hit] : [hit], hit, added: true, shift, kind: "move" };
}

/**
 * What a right-click opens its menu on, as Excalidraw's openContextMenu decides: the element under it, preferring a selected one and taking locked ones too, so a locked element can be unlocked.
 * An element not already selected becomes the selection; a press in the box around two or more selected keeps them. Else it is the canvas menu, and the selection stays.
 * @returns {{ kind: "element" | "canvas", hit: string | null, selected: string[] }}
 */
export function rightClickSelection(elements, selected, point, zoom) {
  const under = hitEvery(elements, point, zoom, selected);
  const hit = under.find((id) => selected.includes(id)) ?? pickHit(elements, under, point, zoom);
  if (hit) return { kind: "element", hit, selected: selected.includes(hit) ? selected : [hit] };
  return { kind: inCommonBox(elements, selected, point, zoom) ? "element" : "canvas", hit: null, selected };
}

/** The selection once a press that did not drag is let go: Shift-click takes off an element the press did not just add, a plain click keeps only what it hit, and a click on empty space in the box around several clears it. @param {Press} press */
export function clickSelection(selected, press) {
  if (!press.hit) return press.kind === "move" ? [] : selected;
  if (press.added) return selected;
  if (!press.shift) return [press.hit];
  return selected.includes(press.hit) ? selected.filter((id) => id !== press.hit) : [...selected, press.hit];
}

/** What a box dragged from a to b selects: every element wholly inside it, as Excalidraw's getElementsWithinSelection; added to what the press kept. @param {Press} press */
export function boxSelection(elements, press, a, b) {
  const x1 = Math.min(a.x, b.x), y1 = Math.min(a.y, b.y), x2 = Math.max(a.x, b.x), y2 = Math.max(a.y, b.y);
  const inside = elements.filter((el) => {
    const e = elementBounds(el);
    return pickable(el) && e.x >= x1 && e.y >= y1 && e.x + e.width <= x2 && e.y + e.height <= y2;
  });
  return [...press.selected, ...inside.map((el) => el.id).filter((id) => !press.selected.includes(id))];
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
