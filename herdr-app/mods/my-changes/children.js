// Which terminals are a coordinator's children, and in what order to show them. Pure: no herdr imports, so node can test it.

/** @typedef {{ address: string, task: string, branch: string, yours: boolean, reviewed: boolean }} Child */
/** @typedef {Child & { chip: string }} QueuedChild */

/** The children of the coordinator at `address`: their terminal, task, branch and review state. Pure. @returns {Child[]} */
export function childrenOf(all, address) {
  return all
    .filter((t) => t.labels?.role === "child" && t.labels?.coord === address)
    .map((t) => ({ address: t.address, task: t.labels?.task ?? t.address, branch: t.labels?.branch ?? "", yours: t.labels?.review === "yours", reviewed: t.labels?.review === "reviewed" }));
}

/** @param {Child} k @returns {QueuedChild} */
const queued = (k) => ({ ...k, chip: k.reviewed ? "Reviewed by you" : "" });

/** The coordinator's "needs you" list: children waiting for the user's review first, under a heading that counts them, then the rest. @param {Child[]} kids @returns {{ heading: string, waiting: QueuedChild[], rest: QueuedChild[] }} */
export function reviewQueue(kids) {
  const waiting = kids.filter((k) => k.yours).map(queued);
  const heading = waiting.length ? `Waiting for your review (${waiting.length})` : "Nothing is waiting for your review";
  return { heading, waiting, rest: kids.filter((k) => !k.yours).map(queued) };
}

/** The base branch a coordinator's child forked from, when `terminal` is one working under `root`; null otherwise, or when the label would read as a git option. Pure. @param {{ cwd?: string, foreground?: { cwd?: string }, labels?: Record<string, string> } | undefined} terminal @param {string} root @returns {string | null} */
export function childBase(terminal, root) {
  const cwd = terminal?.foreground?.cwd ?? terminal?.cwd ?? "", base = terminal?.labels?.base;
  if (terminal?.labels?.role !== "child" || typeof base !== "string" || !base || base.startsWith("-")) return null;
  return cwd === root || cwd.startsWith(`${root}/`) ? base : null;
}

/** Whether the Changes tab lists a coordinator's children instead of its folder's diff: the focused terminal is a coordinator and the user has not asked for its folder. Pure. @param {{ address: string, labels?: Record<string, string> }[]} all @param {string | null} address the focused terminal @param {string | null} folderFor the coordinator whose folder the user asked to see @returns {boolean} */
export function coordinatorListShown(all, address, folderFor) {
  return all.find((t) => t.address === address)?.labels?.role === "coordinator" && folderFor !== address;
}
