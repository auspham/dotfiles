// The Design button's click: shows or hides the drawing pane of the coordinator the user is looking at.

import { exec, focused, hc, home, notify, panes, readTextFile, run, terminals, writeTextFile } from "herdr";
import { EMPTY_SCENE, defaultDesignFile, designPanes, designTarget, sessionName } from "./design.js";

const LIST_SESSIONS = 'ls "$HOME"/.claude/sessions/*.json 2>/dev/null';

/** The coordinator for the current focus, or null. */
export const currentTarget = () => designTarget(focused(), terminals(), panes());

const toast = (title) => notify({ title, level: "warning", timeout: 4000 });

async function readSessionName(sessionId) {
  const files = (await exec("sh", ["-c", LIST_SESSIONS]).catch(() => ({ stdout: "" }))).stdout.split("\n").filter(Boolean);
  const texts = await Promise.all(files.map((file) => readTextFile(file).catch(() => null)));
  return sessionName(texts.filter(Boolean), sessionId);
}

/** The coordinator's drawing: its `design` label, else a new empty one in its knowledge dir, which then becomes the label. */
async function designFile(target) {
  if (target.labels?.design) return target.labels.design;
  const file = defaultDesignFile(home(), target, await readSessionName(target.labels?.["claude.session"]));
  if (!file) return null;
  if ((await readTextFile(file)) === null) {
    await exec("mkdir", ["-p", file.slice(0, file.lastIndexOf("/"))]);
    await writeTextFile(file, EMPTY_SCENE, null);
  }
  await hc(["label", target.address, `design=${file}`]);
  return file;
}

/** Closes the coordinator's drawing pane if it is open, else opens its file right of the coordinator and shows that tab. */
export async function toggleDesign() {
  const target = currentTarget();
  if (!target) return toast("Focus a coordinator or one of its children");
  const { own, drawing } = designPanes(target, panes());
  if (drawing) return run("pane.close", { pane: drawing.pane });
  if (!own) return toast("That coordinator has no pane to draw beside");
  try {
    const file = await designFile(target);
    if (!file) return toast("No place for that coordinator's drawing");
    run("pane.split", { direction: "right", pane: own.pane, mod: "my-design", props: { file } });
    run("tab.select", { id: own.tab });
  } catch (e) {
    notify({ title: "Could not open the drawing", body: String(e), level: "error" });
  }
}
