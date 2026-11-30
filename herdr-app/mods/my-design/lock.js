// Lock and Unlock, as Excalidraw's actionToggleElementLock does them for elements not in a group. Pure: no herdr imports, so node can test it.

import { withLabels } from "./duplicate.js";

/**
 * What Lock or Unlock writes and selects: the selected elements and their labels all locked when none was, else all unlocked.
 * Locking clears the selection and unlocking keeps it, as in Excalidraw. @returns {{ changes: object[], selected: string[] }}
 */
export function lockChanges(elements, selected) {
  const picked = withLabels(elements, selected);
  const lock = picked.every((el) => !el.locked);
  return { changes: picked.map((el) => ({ ...el, locked: lock })), selected: lock ? [] : selected };
}
