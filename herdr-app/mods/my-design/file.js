// The .excalidraw file the pane shows: reloads it when it changes and writes the pane's edits into it without clobbering anyone else's.

import { readTextFile, writeTextFile, watchFolder } from "herdr";
import { parseScene, touchesFile, applyChanges, reuseElements } from "./scene.js";
import { writeElements, writeAppState, carryOn, remember } from "./write.js";
import { emptyHistory, recordEdit, stepChanges, afterUndo, afterRedo } from "./history.js";

const NOTICE_MS = 5000;

export class DesignFile {
  /** @param {string} path absolute */
  constructor(path) {
    this.path = path;
    /** @type {import("./scene.js").Scene | null} the last good drawing */
    this.scene = null;
    /** Why the file cannot be shown as it is: missing, unreadable or not valid. */
    this.error = null;
    /** Why the last edit was not saved, for a few seconds. */
    this.notice = null;
    this.writing = Promise.resolve();
    /** The pane's own edits to undo and redo, for as long as the pane is open. */
    this.history = emptyHistory();
    /** Which copy of an element each of the pane's writes replaced, so a later edit built on that copy carries on (write.js). */
    this.written = new Map();
    /** How many of the pane's edits are shown but not yet written. */
    this.unwritten = 0;
  }

  async watch(cx) {
    const dir = this.path.slice(0, this.path.lastIndexOf("/")) || "/";
    await this.reload();
    cx.notify();
    for (;;) {
      let changed;
      try { changed = await watchFolder(dir); } catch (e) { this.error = `Cannot watch ${dir}: ${e}`; cx.notify(); return; }
      // An empty list is a cancelled or reclaimed watch: watch again, as the shipped Files panel does.
      if (!touchesFile(changed, this.path)) continue;
      await this.reload();
      cx.notify();
    }
  }

  async reload() {
    let text = null;
    try { text = await readTextFile(this.path); } catch (e) { this.error = `Cannot read ${this.path}: ${e}`; return; }
    if (text === null) { this.error = `${this.path} does not exist`; return; }
    const { scene, error } = parseScene(text);
    // A bad save keeps the last good drawing on screen under the error.
    this.error = error;
    // While the pane's edits wait to be written the scene already shows them, and the file does not yet: the last one's reload shows the file.
    if (scene && this.unwritten === 0) this.scene = reuseElements(this.scene, scene);
  }

  /**
   * Shows the changes at once, then writes them after any earlier write and reloads.
   * An edit that lost to a newer copy in the file is never written: the reload drops it and a notice says so. What it wrote is one step to undo. Resolves once written and reloaded.
   * @param {object[]} changes raw elements @param {import("./order.js").Layer | null} layer a layer move of some of them
   */
  edit(changes, cx, layer = null) {
    if (changes.length === 0 || !this.scene) return Promise.resolve();
    this.scene = applyChanges(this.scene, changes, layer);
    this.unwritten++;
    return this.queue(() => this.save(changes, layer), cx);
  }

  /** Shows the grid on or off at once and writes it to the file's appState, which is no undo step. */
  setGrid(on, cx) {
    if (!this.scene) return;
    this.scene = { ...this.scene, grid: { ...this.scene.grid, on } };
    this.unwritten++;
    this.queue(async () => {
      try { await writeAppState(this.path, { gridModeEnabled: on }, { readTextFile, writeTextFile }); } catch (e) { this.notice = `Could not save: ${e instanceof Error ? e.message : e}`; }
      this.unwritten--;
      await this.reload();
    }, cx);
  }

  /** Shows a notice for a few seconds, as an edit's is shown. */
  say(notice, cx) {
    this.notice = notice;
    cx.notify();
    cx.timer.after(NOTICE_MS, (cx) => {
      if (this.notice !== notice) return;
      this.notice = null;
      cx.notify();
    });
  }

  /**
   * Undoes or redoes the pane's last step once earlier writes are done, then reloads to show it. Resolves to the ids it wrote back.
   * Done in the write queue, as a step's versions are known only once its write returns. @param {"undo" | "redo"} which
   */
  step(which, cx) {
    return this.queue(() => this.writeStep(which), cx);
  }

  queue(task, cx) {
    const done = this.writing.then(task);
    this.writing = done;
    cx.spawn(async (cx) => {
      await done;
      cx.notify();
      if (this.notice) cx.timer.after(NOTICE_MS, (cx) => { this.notice = null; cx.notify(); });
    });
    return done;
  }

  async save(edit, layer) {
    const changes = carryOn(edit, this.written);
    const result = await this.write(changes, layer);
    this.unwritten--;
    if (result) remember(this.written, changes, result);
    if (result) this.history = recordEdit(this.history, result);
    await this.reload();
  }

  async writeStep(which) {
    const step = this.history[which].at(-1);
    if (!step) return [];
    const { changes, layer } = stepChanges(step);
    const result = await this.write(changes, layer);
    if (result) this.history = which === "undo" ? afterUndo(this.history, result) : afterRedo(this.history, result);
    await this.reload();
    return result?.applied ?? [];
  }

  async write(changes, layer) {
    try {
      const result = await writeElements(this.path, changes, { readTextFile, writeTextFile }, layer);
      this.notice = result.kept.length > 0 ? "Someone changed this in the file first: reloaded it without your edit." : null;
      return result;
    } catch (e) {
      this.notice = `Could not save: ${e instanceof Error ? e.message : e}`;
      return null;
    }
  }
}
