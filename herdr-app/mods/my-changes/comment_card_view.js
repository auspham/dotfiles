// Draws a thread card from its model, at the heights comment_card.js counts. Drawn inside the virtual list's renderer, so nothing here has handlers: an open card is a list item per part: its header (which folds the thread), its posts and reply box (which open it in the bar) and its Resolve row; a marker is one.

import { div, svg } from "gpui-kit";
import { v_flex, h_flex, Textarea, TextView } from "gpui-base";
import { PX, BTN, postHeight, textHeight, editorHeight, ago } from "./comment_card.js";
import { SIZES } from "./comment_rows.js";
import { queueLabel } from "./comment_bar.js";
import { COMMENT_FONT, BODY_PX } from "./comment_font.js";
import { COPY_W } from "./copy_lines.js";

/** @typedef {import("./comment_card.js").Card} Card */
/** @typedef {import("./comment_card.js").Post} Post */

// The card's chrome (header, chip, times, footer) stays in the UI font; posts use COMMENT_FONT.
export const SANS = "Inter";
// Amber is the theme's ANSI yellow, which code highlighting already uses on this background.
const CHIP = { queued: "ansi3", waiting: "working", answered: "ansi2", resolved: "muted", failed: "blocked" };

/** @param {object} t theme @param {import("./comment_status.js").Chip} chip */
export const chipView = (t, chip) => div().h(20).px(8).flex().flex_none().items_center().rounded_full().text_size(11).font_medium()
  .bg(t[CHIP[chip.tone]] + "22").text_color(t[CHIP[chip.tone]]).child(chip.label);

/** @param {object} t @param {Post} p */
function avatar(t, p) {
  const bg = p.who === "you" ? t.accent : t.working;
  return div().size(18).flex().flex_none().items_center().justify_center().rounded_full().bg(bg).text_size(10).font_bold().text_color(t.background)
    .child((p.name[0] ?? "?").toUpperCase());
}

/** @param {object} t @param {Post} p @param {number} now */
const metaRow = (t, p, now) => h_flex().h(PX.meta).flex_none().gap(8).items_center().child(avatar(t, p))
  .child(div().font_family(COMMENT_FONT).text_size(BODY_PX).font_bold().text_color(t.foreground).child(p.name))
  .when(p.at !== null, (e) => e.child(div().text_size(12).text_color(t.muted).child(ago(p.at ?? 0, now))));

/** A post's text, which can be selected and copied. Its box is as tall as comment_card.js counts, so a different wrap inside never moves the next row, and its line height is the counted row's. @param {object} t @param {Post} p */
const postText = (t, p) => div().h(textHeight(p)).flex_none().overflow_hidden().text_color(p.tone === "error" ? t.blocked : t.foreground)
  .child(TextView.markdown(`post-${p.id}`, p.text).selectable(true).raw_html(false).w_full().font_family(COMMENT_FONT).text_size(BODY_PX).line_height(`${SIZES.body.h}px`));

/** @param {object} t @param {{ post: Post, first: boolean, now: number }} spec */
function postView(t, { post, first, now }) {
  const small = (text, color) => div().h(PX.line).pl(PX.indent).flex().items_center().text_size(12).text_color(color).child(text);
  return v_flex().relative().h(postHeight(post)).flex_none().px(PX.padX).py(PX.pad).when(!first, (e) => e.border_t_1().border_color(t.border))
    .when(post.queued, (e) => e.bg(t.ansi3 + "0d").child(div().absolute().left(0).top(0).bottom(0).w(3).bg(t.ansi3)))
    .child(metaRow(t, post, now)).child(div().h(PX.gap).flex_none())
    .child(div().pl(PX.indent).flex_none().child(postText(t, post)))
    .when(post.more > 0, (e) => e.child(small(`Show more (${post.more} more lines)`, t.accent)))
    .when(post.queued, (e) => e.child(small("Queued, goes out with Send all", t.ansi3).h(PX.note).text_size(11.5)));
}

/** The faux input; a click on it starts a reply in the card, or edits a queued comment there. @param {object} t @param {string} text */
const footView = (t, text) => h_flex().h(PX.foot).flex_none().px(PX.padX).items_center().border_t_1().border_color(t.border)
  .child(div().flex_1().min_w(0).h(30).px(10).flex().items_center().rounded(6).border_1().border_color(t.border).bg(t.background).text_color(t.muted).truncate().child(text));

/** The reply box once it is open: the shared textarea in a box that is as tall as the rows the layout counted. @param {object} t @param {{ editor: import("./comment_card.js").Editor, input: any }} spec */
const editView = (t, { editor, input }) => v_flex().h(editorHeight(editor.rows)).flex_none().px(PX.padX).pt(PX.pad).border_t_1().border_color(t.border)
  .child(div().flex_1().min_h(0).px(10).py(6).rounded(6).border_1().border_color(t.accent).bg(t.background).overflow_hidden()
    .child(Textarea.new(input).w_full().font_family(COMMENT_FONT).text_size(BODY_PX).text_color(t.foreground)));

/** The Resolve row of a card with no editor open; its click is the list's, by the row's key. @param {object} t @param {string} label */
const actionView = (t, label) => h_flex().h(PX.act).flex_none().px(PX.padX).items_start()
  .child(div().h(24).px(10).flex().items_center().rounded(6).border_1().border_color(t.border).text_size(12).text_color(t.foreground).child(label));

/** One button of the editor's action row, as wide as comment_card.js's actionRects counts it. @param {object} t @param {{ label: string, w: number, look: "primary" | "plain" | "danger" }} b */
const button = (t, { label, w, look }) => div().w(w).h(BTN.h).flex().flex_none().items_center().rounded(6).text_size(12).font_medium()
  .when(look !== "danger", (e) => e.justify_center())
  .when(look === "primary", (e) => e.bg(t.accent).text_color(t.background))
  .when(look === "plain", (e) => e.border_1().border_color(t.border).text_color(t.foreground))
  .when(look === "danger", (e) => e.text_color(t.blocked)).child(label);

/** The open editor's one row: Delete on the left, Resolve (when the thread can be) and the primary button on the right. Its click is the list's, so comment_actions.js tells the buttons apart by x. @param {object} t @param {Card} c */
const editActions = (t, c) => h_flex().h(BTN.row).flex_none().px(PX.padX).gap(BTN.gap).items_center()
  .child(button(t, { label: "Delete", w: BTN.remove, look: "danger" })).child(div().flex_1())
  .when(c.resolvable, (e) => e.child(button(t, { label: "Resolve", w: BTN.resolve, look: "plain" })))
  .child(button(t, { label: queueLabel(c.editor?.mode ?? null) ?? "", w: BTN.queue, look: "primary" }));

/** @param {object} t @param {"down" | "right"} dir */
const chevron = (t, dir) => svg(`mods/workspace-chrome/chevron-${dir}.svg`).size(11).flex_none().text_color(t.muted);

/** One piece of a thread card, filling the box it is given: the header, the posts, the reply box, the Resolve row, or the one-line marker. @param {Card | { marker: string }} c @param {object} t theme @param {{ now: number, open: boolean, part: "head" | "body" | "foot" | "actions" | "resolve" | "marker", last: boolean, folded: boolean, input: any }} env open: the bar is on this thread; input: the textarea the open reply box shows; last: the piece closes the card's bottom edge; folded: the marker unfolds the thread on click, so it shows the chevron */
export function cardView(c, t, { now, open, part, last, folded, input }) {
  const box = v_flex().size_full().border_color(open ? t.accent : t.border).bg(t.raised).overflow_hidden().font_family(SANS).text_size(13).text_color(t.foreground);
  if ("marker" in c) return box.rounded(6).border_1().child(h_flex().h(PX.marker).px(PX.padX).gap(8).items_center().text_size(12).text_color(t.muted)
    .when(folded, (e) => e.child(chevron(t, "right"))).child(div().flex_1().min_w(0).truncate().child(c.marker)));
  if (part === "head") return box.rounded_t(6).border_t_1().border_x_1()
    .child(h_flex().h(PX.head).flex_none().px(PX.padX).gap(8).items_center().border_b_1().border_color(t.border).child(chevron(t, "down"))
      .child(div().flex_1().min_w(0).truncate().text_size(12).font_medium().text_color(t.muted).child(c.head)).child(chipView(t, c.chip)));
  const side = box.border_x_1().when(last, (e) => e.rounded_b(6).border_b_1());
  if (part === "body") return side.children(c.posts.map((post, i) => postView(t, { post, first: i === 0, now })));
  if (part === "foot") return side.child(c.editor ? editView(t, { editor: c.editor, input }) : footView(t, c.foot));
  return side.child(part === "actions" ? editActions(t, c) : actionView(t, "Resolve"));
}

/** The Comment row under a selection, as a small accent card, with a Copy chip at its right end that the list's click finds by x. @param {object} t */
export const addView = (t) => h_flex().size_full().px(PX.padX).items_center().rounded(6).border_1().border_color(t.accent + "66").bg(t.accent + "14")
  .font_family(SANS).text_size(13).text_color(t.accent).child(div().flex_1().child("+ Comment on these lines (c)"))
  .child(div().w(COPY_W).h_full().flex().flex_none().items_center().justify_end().text_color(t.muted).child("Copy"));
