// Undo and redo of the pane's own edits, as Excalidraw's History keeps them: each step is what one write changed, every element as the file had it before and as written.
// Only the pane's writes are recorded; an element someone else changed since a step keeps its newer version, so writeElements leaves it as the file has it. Pure: no herdr imports, so node can test it.

/**
 * @typedef {{ pairs: { was: object | null, now: object }[], places: { was: import("./order.js").Places, now: import("./order.js").Places } | null }} Step
 * @typedef {{ undo: Step[], redo: Step[] }} History
 */

/** How many steps undo keeps; the oldest go first. */
export const HISTORY_LIMIT = 100;

/** @returns {History} */
export const emptyHistory = () => ({ undo: [], redo: [] });

const sameCopy = (a, b) => a.id === b.id && a.version === b.version && a.versionNonce === b.versionNonce;
const stepOf = (result) => ({ pairs: result.pairs, places: result.places });
const push = (steps, result) => (result.pairs.length ? [...steps, stepOf(result)].slice(-HISTORY_LIMIT) : steps);

/**
 * The steps with each element a write replaced carried on to its newly written copy, where the step left the file's copy the write replaced.
 * So undoing the pane's edits in turn finds each element as the step before left it; one someone else changed in between is not carried on, and loses.
 * @param {Step[]} steps @param {import("./write.js").WriteResult} result
 */
function rebase(steps, result) {
  const carried = (p) => result.pairs.find((r) => r.was && sameCopy(r.was, p.now))?.now ?? p.now;
  return steps.map((step) => ({ ...step, pairs: step.pairs.map((p) => ({ ...p, now: carried(p) })) }));
}

/** The history once an edit's write landed: it is the newest step to undo, and redo is cleared. An edit that wrote nothing changes nothing. @param {History} history */
export function recordEdit(history, result) {
  if (!result.pairs.length) return history;
  return { undo: push(rebase(history.undo, result), result), redo: [] };
}

/**
 * The changes and layer that write a step back: each element as the file had it before (a new one deleted), stamped with the version the step left,
 * so one that changed since loses to the file's copy. A layer step puts the elements back where they were and clears `index`, as a layer move does.
 * @param {Step} step @returns {{ changes: object[], layer: import("./order.js").Layer | null }}
 */
export function stepChanges(step) {
  const changes = step.pairs.map(({ was, now }) => ({ ...(was ?? { ...now, isDeleted: true }), version: now.version, versionNonce: now.versionNonce }));
  if (!step.places) return { changes, layer: null };
  return { changes: changes.map((el) => ({ ...el, index: null })), layer: { ids: Object.keys(step.places.was), places: step.places.was } };
}

/** The history once the last undo step was written back: what that write did becomes the newest redo step. @param {History} history */
export function afterUndo(history, result) {
  return { undo: rebase(history.undo.slice(0, -1), result), redo: push(rebase(history.redo, result), result) };
}

/** The history once the last redo step was written back: what that write did becomes the newest undo step. @param {History} history */
export function afterRedo(history, result) {
  return { undo: push(rebase(history.undo, result), result), redo: rebase(history.redo.slice(0, -1), result) };
}

/**
 * What a key press asks of history, as Excalidraw's keyTest: Cmd or Ctrl+Z undoes, with Shift redoes, and on Windows Ctrl+Y redoes too.
 * @param {import("gpui-kit").KeyEvent} e @param {string | undefined} platform @returns {"undo" | "redo" | null}
 */
export function historyKey(e, platform) {
  const { control, platform: cmd, shift } = e.modifiers;
  if ((control || cmd) && e.key === "z") return shift ? "redo" : "undo";
  if (platform === "windows" && control && !shift && e.key === "y") return "redo";
  return null;
}
