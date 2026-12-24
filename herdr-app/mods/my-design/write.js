// Writes changed elements into an .excalidraw file without clobbering edits made since they were read, with Excalidraw's own merge rule. Pure: the file calls come in as `io`, so node can test it.

import { moveLayers, placesOf, restorePlaces } from "./order.js";

/** @typedef {{ readTextFile: (path: string) => Promise<string | null>, writeTextFile: (path: string, text: string, expected: string | null) => Promise<unknown> }} FileIO */
/**
 * Ids written, ids left as the file has them because its copy is newer, each written element as the file had it before (null when new) and as written,
 * and for a layer move where each written element was in the array before and after, for undo.
 * @typedef {{ applied: string[], kept: string[], pairs: { was: object | null, now: object }[], places: { was: import("./order.js").Places, now: import("./order.js").Places } | null }} WriteResult
 */

const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/**
 * Merges changed elements into the file as it is now and writes it back.
 * Each changed element carries the version and versionNonce it was read with; it replaces the file's copy unless that copy is newer (see `wins`).
 * The file is read fresh for every attempt and written only if unchanged since that read; if another writer got in between, it is read and merged once more.
 * A layer move is done on the file's array as read, after the merge, so it steps over what the file has now; an element that lost the merge is left where the file has it.
 * @param {string} path @param {object[]} changed raw elements, each with an id @param {FileIO} io @param {import("./order.js").Layer | null} layer
 * @returns {Promise<WriteResult>}
 */
export async function writeElements(path, changed, io, layer = null) {
  try {
    return await mergeAndWrite(path, changed, io, layer);
  } catch {
    return await mergeAndWrite(path, changed, io, layer);
  }
}

async function readDoc(path, io) {
  const text = await io.readTextFile(path);
  if (text === null) throw new Error(`${path} does not exist`);
  const doc = JSON.parse(text);
  if (!isObject(doc) || !Array.isArray(doc.elements)) throw new Error(`${path} is not an Excalidraw file`);
  return { text, doc };
}

/**
 * Sets fields of the file's appState and nothing else, read fresh and written only if unchanged since, retried once as writeElements is.
 * @param {string} path @param {Record<string, unknown>} patch @param {FileIO} io
 */
export async function writeAppState(path, patch, io) {
  const attempt = async () => {
    const { text, doc } = await readDoc(path, io);
    const appState = { ...(isObject(doc.appState) ? doc.appState : {}), ...patch };
    await io.writeTextFile(path, JSON.stringify({ ...doc, appState }, null, 2), text);
  };
  try { await attempt(); } catch { await attempt(); }
}

async function mergeAndWrite(path, changed, io, layer) {
  const { text, doc } = await readDoc(path, io);
  const { elements, ...result } = mergeElements(doc.elements, changed, Date.now(), layer);
  await io.writeTextFile(path, JSON.stringify({ ...doc, elements }, null, 2), text);
  return result;
}

/**
 * The file's elements with the changed ones merged in by id: a winner replaces the file's copy in place (or is added at the end) with version + 1, a new versionNonce and updated = now.
 * A layer move either steps the elements (`move`) or, for undo, puts them back where an earlier write found them (`places`).
 * Every other element, and every field the pane does not know, is kept as the file has it.
 * @param {unknown[]} current @param {object[]} changed @param {number} now @param {import("./order.js").Layer | null} layer
 */
export function mergeElements(current, changed, now, layer = null) {
  const elements = [...current], applied = [], kept = [], pairs = [];
  for (const el of changed) {
    const i = elements.findIndex((e) => isObject(e) && e.id === el.id);
    if (i >= 0 && !wins(el, elements[i])) { kept.push(el.id); continue; }
    const bumped = { ...el, version: num(el.version) + 1, versionNonce: Math.floor(Math.random() * 2 ** 31), updated: now };
    pairs.push({ was: i >= 0 ? elements[i] : null, now: bumped });
    if (i >= 0) elements[i] = bumped; else elements.push(bumped);
    applied.push(el.id);
  }
  const moving = layer ? layer.ids.filter((id) => applied.includes(id)) : [];
  if (!moving.length) return { elements, applied, kept, pairs, places: null };
  const moved = layer.move ? moveLayers(elements, moving, layer.move, layer.editing) : restorePlaces(elements, moving, layer.places);
  return { elements: moved, applied, kept, pairs, places: { was: placesOf(elements, applied), now: placesOf(moved, applied) } };
}

/**
 * Excalidraw's reconcile rule (shouldDiscardRemoteElement): the higher version wins, and on equal versions the lower versionNonce.
 * Compared before bumping, so an edit based on the file's current copy (same version and nonce) wins, and one based on an older copy loses to the newer edit.
 */
function wins(ours, theirs) {
  const a = num(ours.version), b = num(theirs.version);
  return a > b || (a === b && num(ours.versionNonce) <= num(theirs.versionNonce));
}

const copyKey = (el) => `${el.id}:${el.version}:${el.versionNonce}`;

/**
 * The changes, each carried on to the copy the pane itself last wrote in place of the one it was built on, so an edit made before the pane's last write was read back (a held arrow key nudging) does not lose to it.
 * A copy someone else changed since was not written by the pane, so it still wins. @param {Map<string, object>} written from `remember`
 */
export function carryOn(changes, written) {
  return changes.map((el) => {
    let now = el;
    while (written.has(copyKey(now))) {
      const copy = written.get(copyKey(now));
      now = { ...now, version: copy.version, versionNonce: copy.versionNonce };
    }
    return now;
  });
}

/** Notes which copy each written element replaced, for `carryOn`. @param {Map<string, object>} written @param {object[]} changes as passed to writeElements @param {WriteResult} result */
export function remember(written, changes, result) {
  for (const { now } of result.pairs) {
    const base = changes.find((el) => el.id === now.id);
    if (base) written.set(copyKey(base), now);
  }
}
