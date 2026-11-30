// The Find box at the top right, with the count and a row per match, and the highlight on each match, as Excalidraw's SearchMenu draws them in its sidebar: the matches in yellow, the one in focus in orange.

import { div } from "gpui-kit";
import { InputState, Input, h_flex, v_flex } from "gpui-base";
import { theme } from "herdr";
import { findMatches, clampFocus, stepFocus, focusMatch, closeSearch, countLabel, matchPreview } from "./search.js";
import { toScreen } from "./view.js";

const BOX_W = 280;
const MARGIN = 16;
const LIST_MAX_H = 240;
// Excalidraw's search highlight colours.
const MATCH = "#ffd43b";
const FOCUSED = "#fd7e14";

/** The query box's state, made once in init: typing finds again from the top, and Enter or Shift+Enter steps on or back. @param {import("./main.js").default} pane */
export function newQueryBox(pane) {
  const query = InputState.new({ placeholder: "Find on canvas" });
  query.on("change", (_e, cx) => { if (pane.search) focusMatch(pane, 0, cx); });
  query.on("submit", (e, cx) => { if (pane.search) focusMatch(pane, stepFocus(pane.search.focus, matchesOf(pane).length, e?.shift === true), cx); });
  // So the canvas has its keys back once it is pressed, while the box stays open.
  query.on("focus", (_e, cx) => { if (pane.search) pane.search.typing = true; cx.notify(); });
  query.on("blur", (_e, cx) => { if (pane.search) pane.search.typing = false; cx.notify(); });
  return query;
}

const matchesOf = (pane) => (pane.scene ? findMatches(pane.scene.raw, pane.query.value()) : []);

/** The highlight on each text with a match while Find is open, drawn over the drawing and under the toolbar and panel. @param {import("./main.js").default} pane @returns {object[]} */
export function drawMatchMarks(pane) {
  if (!pane.search || !pane.view) return [];
  const matches = matchesOf(pane);
  const focusedId = matches[clampFocus(pane.search.focus, matches.length)]?.id ?? null;
  const ids = [...new Set(matches.map((m) => m.id))];
  return ids.map((id) => pane.scene.raw.find((el) => el.id === id)).filter(Boolean).map((el) => highlight(pane.view, el, el.id === focusedId));
}

function highlight(view, el, focused) {
  const at = toScreen(view, { x: el.x, y: el.y });
  return div().absolute().left(at.x - 2).top(at.y - 2).w(el.width * view.zoom + 4).h(el.height * view.zoom + 4)
    .rounded(3).border_2().border_color(focused ? FOCUSED : MATCH).bg((focused ? FOCUSED : MATCH) + "33");
}

/** The box while Find is open, else nothing. Presses and the wheel on it stay there, so they never reach the canvas below. @param {import("./main.js").default} pane */
export function drawSearchBox(pane) {
  if (!pane.search) return [];
  const t = theme();
  const query = pane.query.value();
  const matches = matchesOf(pane);
  const focus = clampFocus(pane.search.focus, matches.length);
  const top = h_flex().px(10).py(6).gap(8).items_center()
    .child(div().flex_1().min_w(0).child(Input.new(pane.query).w_full()))
    .child(div().flex_none().text_size(12).text_color(t.muted).child(countLabel(focus, matches.length, query)));
  const rows = matches.map((m, i) => matchRow(pane, t, { match: m, i, focused: i === focus, length: query.length }));
  return [v_flex().id("search-box").absolute().top(MARGIN).right(MARGIN).w(BOX_W).overflow_hidden()
    .rounded(6).border_1().border_color(t.accent).bg(t.raised).shadow_md().text_size(13).text_color(t.foreground)
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_mouse_down("right", (_e, cx) => cx.stop_propagation())
    .on_scroll_wheel((_e, cx) => cx.stop_propagation())
    .child(top)
    .when(rows.length > 0, (e) => e.child(v_flex().id("search-matches").max_h(LIST_MAX_H).overflow_y_scroll().border_t_1().border_color(t.border).children(rows)))];
}

// A row with the match in bold among the words around it; a click puts it in focus.
function matchRow(pane, t, { match, i, focused, length }) {
  const el = pane.scene.raw.find((e) => e.id === match.id);
  const preview = matchPreview(el?.originalText ?? el?.text ?? "", match.index, length);
  return h_flex().id(`search-match-${i}`).flex_none().px(10).py(4).cursor_pointer().when(focused, (e) => e.bg(t.accent + "22"))
    .on_click((_e, cx) => focusMatch(pane, i, cx))
    .child(div().truncate().child(preview.before)).child(div().flex_none().font_bold().child(preview.match)).child(div().min_w(0).truncate().child(preview.after));
}

/** The pane's keys while Find is open: Esc closes it, and while the query box has the keyboard the arrows step and every other key is left to the box. False leaves the key to the canvas. @param {import("./main.js").default} pane */
export function searchKey(pane, e, cx) {
  if (e.key === "escape") closeSearch(pane, cx);
  else if (!pane.search.typing) return false;
  else if (e.key === "up" || e.key === "down") focusMatch(pane, stepFocus(pane.search.focus, matchesOf(pane).length, e.key === "up"), cx);
  return true;
}
