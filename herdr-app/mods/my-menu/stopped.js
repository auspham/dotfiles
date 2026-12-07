/** @typedef {{ address: string, state?: string, labels?: Record<string, string>, program?: { shell?: boolean } }} Terminal */
/** @typedef {{ address: string, session: string }} Stopped */

/** The live terminals of a space that hold a Claude session but sit at a shell prompt. @param {Terminal[]} terminals @param {string} space @returns {Stopped[]} */
export function stoppedIn(terminals, space) {
  const found = [];
  for (const t of terminals) {
    const session = t.labels?.["claude.session"];
    if (t.labels?.["herdr.space"] === space && session && t.state === "live" && t.program?.shell) found.push({ address: t.address, session });
  }
  return found;
}

/** The menu label for resuming `n` agents. @param {number} n */
export const resumeLabel = (n) => `Resume ${n} agent${n === 1 ? "" : "s"}`;

/** The line typed into a stopped terminal. @param {Stopped} s */
export const resumeLine = (s) => `claude --resume ${s.session}`;
