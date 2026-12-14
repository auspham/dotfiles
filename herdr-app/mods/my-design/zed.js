// "Open in Zed": opens each link's project folder with the file focused, as the Changes pane does.

import { exec } from "herdr";
import { groupByRoot, linkFolder } from "./zedlinks.js";

const ZED = 'if command -v zed-nightly >/dev/null; then exec zed-nightly "$@"; else exec zed "$@"; fi';

/** The git top level of a folder, or the folder itself when it is not in git. @param {string} folder @returns {Promise<string>} */
async function projectRoot(folder) {
  const r = await exec("git", ["-C", folder, "rev-parse", "--show-toplevel"]);
  return r.code === 0 && r.stdout.trim() ? r.stdout.trim() : folder;
}

/** Opens each project folder in Zed with its links; a failure (no zed, no window) is dropped so the pane carries on. @param {string[]} links */
export async function openInZed(links) {
  try {
    const folders = [...new Set(links.map(linkFolder))];
    const roots = new Map(await Promise.all(folders.map(async (f) => /** @type {[string, string]} */ ([f, await projectRoot(f).catch(() => f)]))));
    for (const { root, links: rootLinks } of groupByRoot(links, (f) => roots.get(f) ?? f)) {
      await exec("sh", ["-c", ZED, "sh", root, ...rootLinks]);
    }
  } catch {
    // zed is not installed or could not start
  }
}
