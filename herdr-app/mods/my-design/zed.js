// "Open in Zed": opens links in the Zed window that was last active.

import { exec } from "herdr";

/** Runs zed on the links; a failure (no zed, no window) is dropped so the pane carries on. @param {string[]} links */
export async function openInZed(links) {
  try {
    await exec("zed", ["--existing", ...links]);
  } catch {
    // zed is not installed or could not start
  }
}
