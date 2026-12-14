/** Splits a link such as /abs/path/file.ts:123 into its path and optional line. @param {string} link @returns {{ path: string, line?: number }} */
export function splitLink(link) {
  const m = /^(.*):(\d+)$/.exec(link);
  return m ? { path: m[1], line: Number(m[2]) } : { path: link };
}

/** The folder a link's file is in. @param {string} link */
export function linkFolder(link) {
  const { path } = splitLink(link);
  return path.slice(0, path.lastIndexOf("/")) || "/";
}

/** Groups links by project root, in first-seen order; rootOf gives the root of a link's folder. @param {string[]} links @param {(folder: string) => string} rootOf @returns {{ root: string, links: string[] }[]} */
export function groupByRoot(links, rootOf) {
  /** @type {Map<string, string[]>} */
  const groups = new Map();
  for (const link of links) {
    const root = rootOf(linkFolder(link));
    groups.set(root, [...(groups.get(root) ?? []), link]);
  }
  return [...groups].map(([root, rootLinks]) => ({ root, links: rootLinks }));
}
