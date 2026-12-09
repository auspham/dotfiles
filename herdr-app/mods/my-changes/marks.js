// What a reviewed tick is keyed and compared by, kept apart from main.js so node can test it.

/** The part of a marks key that names the range. Branch has no sha, so a rebase keeps the ticks; Since review follows its snapshot, other ranges their base. @param {string} range @param {string | null} snapshot @param {string | null} against @returns {string} */
export function markRange(range, snapshot, against) {
  if (range === "work" || range === "branch") return range;
  return (range === "review" ? snapshot ?? against : against) ?? "HEAD";
}

/** A diff line with its hunk's line numbers dropped, so moving a hunk (a rebase over upstream edits above it) does not change what a tick was compared with. @param {string} line @returns {string} */
export function stableLine(line) {
  return line.startsWith("@@") ? line.replace(/^@@ -\S+ \+\S+ @@/, "@@") : line;
}
