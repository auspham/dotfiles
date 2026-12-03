import assert from "node:assert/strict";
import { enterEditor, doubleClickEditor, textToolEditor, savesTyping, setLabel, setText, startingText, wrapsWhileTyped, editChanges, selectedAfter, editorBox } from "../editing.js";
import { DEFAULT_STYLE } from "../build.js";
import { hitTest } from "../hit.js";

const style = DEFAULT_STYLE;
const key = (k, modifiers = {}) => ({ key: k, modifiers: { control: false, platform: false, alt: false, ...modifiers } });
const byId = (changes) => Object.fromEntries(changes.map((el) => [el.id, el]));

// A made-up board: an unfilled box "a" labelled "Ask", a filled box "b" with no label, an arrow "ab" between them, a free note, and a line.
function board() {
  const a = { id: "a", type: "rectangle", x: 0, y: 0, width: 100, height: 60, backgroundColor: "transparent", boundElements: [{ type: "text", id: "a-label" }] };
  const aLabel = { id: "a-label", type: "text", x: 33.5, y: 17.5, width: 33, height: 25, text: "Ask", originalText: "Ask", fontSize: 20, lineHeight: 1.25, textAlign: "center", verticalAlign: "middle", containerId: "a" };
  const b = { id: "b", type: "rectangle", x: 300, y: 0, width: 100, height: 60, backgroundColor: "#a5d8ff", boundElements: null };
  const ab = { id: "ab", type: "arrow", x: 106, y: 30, width: 188, height: 0, points: [[0, 0], [188, 0]], boundElements: null };
  const note = { id: "note", type: "text", x: 0, y: 200, width: 55, height: 25, text: "hello", originalText: "hello", fontSize: 20, lineHeight: 1.25, textAlign: "left", containerId: null };
  const line = { id: "line", type: "line", x: 300, y: 20, width: 50, height: 0, points: [[0, 0], [50, 0]] };
  return [a, aLabel, b, ab, note, line];
}
const els = board();
const opens = (editor) => [editor.id, editor.containerId];

{
  assert.deepEqual(opens(enterEditor(els, "note", style)), ["note", null], "Enter on a selected text edits that text");
  assert.deepEqual(opens(enterEditor(els, "a", style)), [null, "a"], "Enter on a selected box edits its label");
  assert.deepEqual(opens(enterEditor(els, "b", style)), [null, "b"], "Enter on a box with no label starts one");
  assert.deepEqual(opens(enterEditor(els, "ab", style)), [null, "ab"], "Enter on an arrow edits its label");
  assert.equal(enterEditor(els, "line", style), null, "Enter on a line opens nothing, since a line takes no label");
  assert.equal(enterEditor(els, null, style), null, "Enter with nothing selected opens nothing");
}
{
  assert.deepEqual(opens(doubleClickEditor(els, "note", { x: 10, y: 210 }, style)), ["note", null], "a double-click on a text edits it");
  assert.deepEqual(opens(doubleClickEditor(els, "a", { x: 50, y: 30 }, style)), [null, "a"], "a double-click on a labelled box edits its label");
  assert.deepEqual(opens(doubleClickEditor(els, null, { x: 10, y: 50 }, style)), [null, "a"], "a double-click inside a labelled unfilled box, away from its outline, still edits its label");
  assert.deepEqual(opens(doubleClickEditor(els, "b", { x: 310, y: 50 }, style)), [null, "b"], "a double-click on a filled box starts its label, wherever it lands");
  const shape = [{ id: "c", type: "rectangle", x: 0, y: 0, width: 200, height: 100, backgroundColor: "transparent" }];
  assert.deepEqual(opens(doubleClickEditor(shape, null, { x: 110, y: 55 }, style)), [null, "c"], "a double-click near an unfilled box's centre starts its label");
  const far = doubleClickEditor(shape, null, { x: 20, y: 20 }, style);
  assert.deepEqual([...opens(far), far.at], [null, null, { x: 20, y: 20 }], "a double-click inside an unfilled box far from its centre starts a free text there");
  assert.deepEqual(opens(doubleClickEditor(els, null, { x: 600, y: 600 }, style)), [null, null], "a double-click on empty canvas starts a free text");
  assert.deepEqual(opens(doubleClickEditor(els, "line", { x: 320, y: 20 }, style)), [null, null], "a double-click on a line starts a free text, even inside a box");
}
{
  // A Text tool click as the pane makes it: hitTest answers what is under the point first.
  const drawn = els.map((el) => ({ strokeWidth: 2, ...el }));
  const click = (elements, point, noLabel = false) => textToolEditor(elements, hitTest(elements, point, 1), { point, zoom: 1, noLabel }, style);
  assert.deepEqual(opens(click(drawn, { x: 50, y: 30 })), [null, "a"], "a Text click on a label's text edits the label");
  const off = click(drawn, { x: 10, y: 50 });
  assert.deepEqual([...opens(off), off.at], [null, null, { x: 10, y: 50 }], "a Text click inside a labelled box away from its text starts a free text there");
  assert.deepEqual(opens(click(drawn, { x: 1, y: 30 })), [null, null], "a Text click on a labelled box's outline starts a free text");
  assert.deepEqual(opens(click(drawn, { x: 10, y: 210 })), ["note", null], "a Text click on a free text edits it");
  assert.deepEqual(opens(click(drawn, { x: 345, y: 35 })), [null, "b"], "a Text click near an empty filled box's centre starts its label");
  assert.deepEqual(opens(click(drawn, { x: 310, y: 50 })), [null, null], "a Text click on an empty filled box away from its centre starts a free text on it");
  assert.deepEqual(opens(click(drawn, { x: 345, y: 35 }, true)), [null, null], "a Text click near an empty box's centre with Cmd or Ctrl starts a free text");
  assert.deepEqual(opens(click(drawn, { x: 200, y: 31 })), [null, "ab"], "a Text click on an unlabelled arrow's middle starts its label");
  assert.deepEqual(opens(click(drawn, { x: 600, y: 600 })), [null, null], "a Text click on empty canvas starts a free text");
  const empty = [{ id: "c", type: "rectangle", x: 0, y: 0, width: 200, height: 100, strokeWidth: 2, backgroundColor: "transparent" }];
  assert.deepEqual(opens(click(empty, { x: 110, y: 55 })), [null, "c"], "a Text click near an empty unfilled box's centre starts its label");
  const nested = [
    { id: "outer", type: "rectangle", x: 0, y: 0, width: 400, height: 400, strokeWidth: 2, backgroundColor: "transparent" },
    { id: "inner", type: "ellipse", x: 150, y: 150, width: 100, height: 100, strokeWidth: 2, backgroundColor: "transparent" },
  ];
  assert.deepEqual(opens(click(nested, { x: 205, y: 200 })), [null, "inner"], "of two empty boxes centred on the click, the smaller one gets the label");
  const hidden = [{ ...nested[1], id: "under" }, { ...nested[0], id: "cover", backgroundColor: "#ffc9c9" }];
  assert.deepEqual(opens(click(hidden, { x: 205, y: 200 })), [null, "cover"], "a filled box on top hides the box under it");
}
{
  for (const k of [key("escape"), key("enter", { platform: true }), key("enter", { control: true })]) assert.equal(savesTyping(k), true, `${k.key} with ${JSON.stringify(k.modifiers)} saves`);
  for (const k of [key("enter"), key("r"), key("delete")]) assert.equal(savesTyping(k), false, `plain ${k.key} is typed, not a save`);
}
{
  const [label, box] = setLabel(els, els[2], "Handle the request", style);
  assert.deepEqual([label.containerId, label.text, label.originalText], ["b", "Handle\nthe\nrequest", "Handle the request"], "a new label wraps to its box and keeps what was typed");
  assert.deepEqual([box.height, box.boundElements], [85, [{ type: "text", id: label.id }]], "its box grows taller to hold it and lists it");
  const bound = [{ ...els[2], boundElements: [{ id: "in", type: "arrow" }] }, { id: "in", type: "arrow", x: 350, y: 120, width: 0, height: 54, points: [[0, 0], [0, -54]], endBinding: { elementId: "b", mode: "orbit", fixedPoint: [0.5, 1.1] } }];
  const grown = byId(setLabel(bound, bound[0], "Handle the request", style));
  assert.deepEqual([grown.in.y + grown.in.points[1][1], grown.in.y], [93.5, 120], "an arrow bound to the bottom of a growing box keeps its end at the same share of the new height, and its other end");
  const [edited, ...rest] = setLabel(els, els[0], "Ask more", style);
  assert.deepEqual([edited.id, edited.text, edited.x, rest.length], ["a-label", "Ask more", 6, 0], "an edited label that fits keeps its element, recentres and leaves the box alone");
  const gone = byId(setLabel(els, els[0], " \n ", style));
  assert.deepEqual([gone["a-label"].isDeleted, gone.a.boundElements], [true, []], "a label saved blank is deleted and its box forgets it");
  assert.deepEqual(setLabel(els, els[2], "", style), [], "a blank new label adds nothing");
  const [arrowLabel] = setLabel(els, els[3], "calls", style);
  assert.deepEqual([arrowLabel.x + arrowLabel.width / 2, arrowLabel.y + arrowLabel.height / 2], [200, 30], "an arrow's label sits halfway along it");
}
{
  const note = els[4];
  assert.deepEqual(setText(els, note, "hi\nthere")[0], { ...note, text: "hi\nthere", originalText: "hi\nthere", width: 55, height: 50 }, "a free text grows to its longest line and one line height per line");
  assert.equal(setText(els, { ...note, textAlign: "center" }, "hi")[0].x, 16.5, "a centred free text keeps its centre");
  const fixed = setText(els, { ...note, width: 70, autoResize: false }, "hello world")[0];
  assert.deepEqual([fixed.text, fixed.originalText, fixed.width, fixed.height], ["hello\nworld", "hello world", 70, 50], "a text given a width by a side handle wraps to it and keeps it");
  assert.equal(setText(els, note, "  ")[0].isDeleted, true, "a free text saved blank is deleted");
}
{
  const label = { id: null, containerId: "a", at: { x: 50, y: 30 }, style };
  const fresh = { id: null, containerId: null, at: { x: 500, y: 500 }, style };
  assert.equal(startingText(els, label), "Ask", "editing a label starts from what was typed");
  assert.equal(startingText(els, fresh), "", "a new text starts empty");
  assert.equal(wrapsWhileTyped(els, label), true, "a label wraps while typed");
  const fixedNote = { id: "note", containerId: null, at: { x: 0, y: 200 }, style };
  assert.equal(wrapsWhileTyped([{ ...els[4], autoResize: false }], fixedNote), true, "a free text with a fixed width wraps while typed");
  assert.equal(wrapsWhileTyped(els, fresh), false, "a new free text does not wrap while typed");
  assert.deepEqual(editChanges(els, label, "Ask"), [], "saving an unchanged label writes nothing");
  assert.deepEqual(editChanges(els, fresh, "   "), [], "saving a blank new text writes nothing");
  const [made] = editChanges(els, fresh, "two\nlines ");
  assert.deepEqual([made.type, made.x, made.y, made.text, made.width, made.height], ["text", 500, 500, "two\nlines ", 66, 50], "a new free text is saved where it was started, as typed, sized to its lines");
  assert.equal(editChanges(els, { ...fresh, id: "gone" }, "x").length, 0, "a text deleted elsewhere while typing is not brought back");
  assert.equal(selectedAfter(fresh, [made], "two"), made.id, "after a save the new text is selected");
  assert.equal(selectedAfter(label, [], "Ask"), "a", "after a label is saved, even unchanged, its box is selected");
  assert.equal(selectedAfter(label, [], " "), null, "nothing is selected when the text was removed");
}
{
  const label = { id: null, containerId: "b", at: { x: 350, y: 30 }, style };
  const box = editorBox(els, label, editChanges(els, label, "Go"));
  assert.deepEqual([box.x, box.width, box.y, box.height], [339, 33, 17.5, 50], "a label's textarea starts at the label's left, a space wider than it, with a spare line below");
  const note = { id: "note", containerId: null, at: { x: 0, y: 200 }, style };
  const free = editorBox(els, note, editChanges(els, note, "hello"));
  assert.deepEqual([free.text.id, free.x, free.width], ["note", 0, 66], "a free text's textarea starts at the text");
  const empty = editorBox(els, label, []);
  assert.deepEqual([empty.text.text, empty.x, empty.y], ["", 350, 17.5], "a new label's textarea starts empty in the middle of its box");
  const asked = { id: null, containerId: "a", at: { x: 50, y: 30 }, style };
  const emptied = editorBox(els, asked, editChanges(els, asked, ""));
  assert.equal(emptied.text.text, "", "a label cleared to nothing draws as empty, not as it was saved");
  const cleared = editorBox(els, note, editChanges(els, note, ""));
  assert.deepEqual([cleared.text.text, cleared.x, cleared.y], ["", 0, 200], "a text cleared to nothing draws as empty where it began");
}
console.log("editing ok");
