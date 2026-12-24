// What the pane draws over its background each frame: the drawing with any gesture in progress, the selection and a selection box being dragged, the textarea being typed in, the toolbar, the properties panel, the comment pins and card, the Find box, a note and the right-click menu.

import { applyChanges } from "./scene.js";
import { drawScene, drawSelection, drawSelectionBox, drawHandles, drawPointHandles } from "./draw.js";
import { resizeFrame, pointedElement, absolutePoints } from "./handles.js";
import { elementBounds, sceneBounds } from "./bounds.js";
import { drawEditor } from "./editor.js";
import { editChanges, editorBox } from "./editing.js";
import { previewChanges, fadedElements } from "./erase.js";
import { toolButtons, drawToolbar, drawNote } from "./toolbar.js";
import { drawPanel } from "./panel.js";
import { drawSwitchRow } from "./switchrow.js";
import { drawMenu } from "./contextmenu.js";
import { drawThreads } from "./card.js";
import { drawMatchMarks, drawSearchBox } from "./searchbox.js";
import { drawGrid } from "./gridlayer.js";
import { isGridOn } from "./appearance.js";

/** @param {import("./main.js").default} pane */
export function drawLayers(pane) {
  const { view, gesture, doc } = pane;
  const layers = [];
  // A gesture in progress, or the typing, is drawn as its changes would leave the file, so a container grows as its label does.
  const typed = pane.scene && pane.editor ? editChanges(pane.scene.raw, pane.editor, pane.input.value()) : [];
  let scene = pane.scene && gesture ? applyChanges(pane.scene, previewChanges(pane.scene.raw, gesture, pane.style, view.zoom)) : pane.scene;
  if (scene && typed.length) scene = applyChanges(scene, typed);
  // Pending flowchart nodes show faded, as Excalidraw draws them, until Cmd or Ctrl is let go.
  const pending = pane.flowchart?.changes;
  if (scene && pending) scene = applyChanges(scene, fadedElements(pending, pending.slice(1).map((el) => el.id)));
  const box = pane.scene && pane.editor ? editorBox(pane.scene.raw, pane.editor, typed) : null;
  // The text being typed is drawn by the textarea alone; its empty box still masks an arrow's line.
  if (scene && box) scene = { ...scene, elements: scene.elements.map((el) => (el.id === box.text.id ? { ...el, text: "" } : el)) };
  if (isGridOn() && scene && view && pane.size) layers.push(drawGrid(scene.grid, view, pane.size));
  if (scene && view) layers.push(drawScene(scene, view, pane.cache));
  layers.push(...drawMatchMarks(pane));
  const selected = scene && view ? scene.elements.filter((el) => pane.selected.includes(el.id)) : [];
  const pointed = pane.editor ? null : pointedElement(selected);
  // Excalidraw shows a two-point arrow or line by its points alone.
  for (const el of selected) if (!(el === pointed && el.points.length <= 2)) layers.push(drawSelection(elementBounds(el), view, false));
  if (selected.length > 1) layers.push(drawSelection(sceneBounds(selected), view, true));
  // Excalidraw hides the resize handles while text is typed.
  const frame = pane.editor || selected.every((el) => el.locked) ? null : resizeFrame(selected);
  if (frame) layers.push(...drawHandles(frame, view));
  if (pointed) layers.push(...drawPointHandles(absolutePoints(pointed), view));
  if (gesture?.kind === "box" && view) layers.push(drawSelectionBox(gesture.start, gesture.at, view));
  if (box && view) layers.push(...drawEditor(box, pane.input, view, pane.caret?.on ?? false));
  const row = drawSwitchRow(pane);
  if (row) layers.push(row);
  const tools = toolButtons(pane.tool, pane.locked, (tool, cx) => pane.pickTool(tool, cx), (cx) => pane.toggleLock(cx));
  layers.push(drawToolbar(tools));
  const panel = drawPanel(pane);
  if (panel) layers.push(panel);
  layers.push(...drawThreads(pane, scene));
  layers.push(...drawSearchBox(pane));
  const note = doc.error ?? doc.notice;
  if (note) layers.push(drawNote(note, doc.error ? "#c92a2a" : "#1971c2"));
  const menu = drawMenu(pane);
  if (menu) layers.push(menu);
  return layers;
}
