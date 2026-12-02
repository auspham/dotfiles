// The comment pins and the open card, drawn natively in the theme's colours as the Changes panel draws its comment cards: a pin with the post count at the top right of every element with an open thread, and beside the element the open card with its posts, a status chip, a reply box, Send and Resolve.

import { div } from "gpui-kit";
import { v_flex, h_flex, Textarea, TextView } from "gpui-base";
import { theme } from "herdr";
import { threadOf, threadChip, pinsFor, screenBox, cardSpot, subjectOf } from "./threads.js";
import { toggleCard, sendReply, resolveCard } from "./comment.js";
import { startCardResize } from "./cardsize.js";
import { appZoom } from "./pointer.js";

const CARD_W = 320;
const CARD_MAX_H = 420;
const PANE_MARGIN = 32;
// The Changes panel's fonts: its chrome in the UI font, posts in a coding font that reads code and prose alike.
const SANS = "Inter";
const POST_FONT = "Fira Code";
const CHIP = { waiting: "working", answered: "ansi2", resolved: "muted" };
const NAMES = { user: "You", coordinator: "Coordinator" };

/** The pins and the open card over the drawing as the scene shows it now, so they follow a drag. @param {import("./main.js").default} pane @param {import("./scene.js").Scene | null} scene */
export function drawThreads(pane, scene) {
  if (!scene || !pane.view || !pane.size) return [];
  const t = theme();
  const pins = pinsFor(scene.raw, pane.view).map((pin) => pinView(pane, t, pin));
  const el = pane.card ? scene.raw.find((e) => e.id === pane.card.id) : null;
  return el ? [...pins, cardView(pane, t, scene, el)] : pins;
}

// Presses on a pin or the card stop there, so they never select, draw or open the menu on the canvas below.
const stopPresses = (el) => el.on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_mouse_down("right", (_e, cx) => cx.stop_propagation());

// A speech bubble whose square corner points at the element's corner.
function pinView(pane, t, pin) {
  const open = pane.card?.id === pin.id;
  return div().id(`pin-${pin.id}`).absolute().left(pin.x - 4).top(pin.y - 20).h(22).min_w(24).px(7).flex().items_center().justify_center()
    .rounded(11).rounded_bl(2).border_1().border_color(t.accent).bg(open ? t.accent : t.raised).shadow_md().cursor_pointer()
    .font_family(SANS).text_size(12).font_semibold().text_color(open ? t.background : t.accent)
    .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); toggleCard(pane, pin.id, cx); })
    .on_mouse_down("right", (_e, cx) => cx.stop_propagation())
    .child(String(pin.count));
}

function cardView(pane, t, scene, el) {
  const thread = threadOf(el) ?? { id: "", resolved: false, posts: [] };
  const height = Math.min(CARD_MAX_H, pane.size.height - PANE_MARGIN);
  // Once resized the card keeps the box the grip gave it; until then cardSpot places it.
  const box = pane.card.box ?? { ...cardSpot(screenBox(el, pane.view), pane.size, { width: CARD_W, height }), width: CARD_W, height };
  const resized = pane.card.box !== undefined;
  const now = Date.now();
  const posts = thread.posts.map((post, i) => postView(pane, t, post, i, now));
  // The wheel scrolls the posts, not the canvas.
  return stopPresses(v_flex().id("comment-card")).on_size_change((size, cx) => rememberDrawn(pane, size, cx)).absolute().left(box.x).top(box.y).w(box.width).when(resized, (e) => e.h(box.height)).max_h(resized ? box.height : height).overflow_hidden()
    .rounded(6).border_1().border_color(t.accent).bg(t.raised).shadow_md().font_family(SANS).text_size(13).text_color(t.foreground)
    .on_scroll_wheel((_e, cx) => cx.stop_propagation())
    .child(header(t, subjectOf(scene.raw, el.id), thread))
    .when(posts.length > 0, (e) => e.child(v_flex().id("comment-posts").min_h(0).flex_shrink(1).when(resized, (x) => x.flex_1()).overflow_y_scroll().border_b_1().border_color(t.border).children(posts)))
    .child(footer(pane, t, thread))
    .child(grip(pane, t, box));
}

// The card's drawn height, which a short card has less of than its box says, so a drag starts from what is on screen.
function rememberDrawn(pane, size, cx) {
  const drawn = { width: size.width / appZoom(), height: size.height / appZoom() };
  if (!pane.card || (pane.card.drawn?.height === drawn.height && pane.card.drawn?.width === drawn.width)) return;
  pane.card.drawn = drawn;
  cx.notify();
}

// The corner to drag, at the card's bottom right.
const grip = (pane, t, box) => div().id("card-grip").absolute().right(0).bottom(0).size(16).cursor_nwse_resize()
  .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); startCardResize(pane, { ...box, ...pane.card?.drawn }, { x: e.position.x / appZoom(), y: e.position.y / appZoom() }); })
  .child(div().absolute().right(4).bottom(4).size(7).border_r_1().border_b_1().border_color(t.muted));

const header = (t, subject, thread) => h_flex().h(34).flex_none().px(14).gap(8).items_center().border_b_1().border_color(t.border)
  .child(div().flex_1().min_w(0).truncate().text_size(12).font_medium().text_color(t.muted).child(subject))
  .when(thread.posts.length > 0, (e) => e.child(chipView(t, threadChip(thread))));

const chipView = (t, chip) => div().h(20).px(8).flex().flex_none().items_center().rounded_full().text_size(11).font_medium()
  .bg(t[CHIP[chip.tone]] + "22").text_color(t[CHIP[chip.tone]]).child(chip.label);

const avatar = (t, by) => div().size(18).flex().flex_none().items_center().justify_center().rounded_full().bg(by === "user" ? t.accent : t.working)
  .text_size(10).font_bold().text_color(t.background).child(NAMES[by][0]);

// Time since a post, as the Changes panel says it.
function ago(at, now) {
  const m = Math.floor((now - at) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  return m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`;
}

// Raw HTML shows as text, since agents write these posts; links open as TextView does by default.
const postBody = (pane, t, post, index) => TextView.markdown(`post-${index}`, post.text).selectable().raw_html(false)
  .on_selection_change((selection, cx) => { pane.postSelection = selection?.text ?? null; cx.notify(); })
  .ml(26).font_family(POST_FONT).text_size(13).text_color(t.foreground);

function postView(pane, t, post, index, now) {
  const first = index === 0;
  const meta = h_flex().h(22).gap(8).items_center().child(avatar(t, post.by)).child(div().font_family(POST_FONT).font_bold().child(NAMES[post.by]))
    .when(post.at !== null, (e) => e.child(div().text_size(12).text_color(t.muted).child(ago(post.at ?? 0, now))));
  return v_flex().flex_none().px(14).py(10).gap(4).when(!first, (e) => e.border_t_1().border_color(t.border))
    .child(meta).child(postBody(pane, t, post, index));
}

function footer(pane, t, thread) {
  const box = div().px(10).py(6).rounded(6).border_1().border_color(t.accent).bg(t.background)
    .child(Textarea.new(pane.reply).w_full().font_family(POST_FONT).text_size(13).text_color(t.foreground));
  const canResolve = thread.posts.length > 0 && !thread.resolved;
  const buttons = h_flex().gap(8).items_center()
    .when(canResolve, (e) => e.child(button(t, { id: "card-resolve", label: "Resolve", primary: false }, (cx) => resolveCard(pane, cx))))
    .child(div().flex_1()).child(button(t, { id: "card-send", label: "Send", primary: true }, (cx) => sendReply(pane, cx)));
  return v_flex().flex_none().p(12).gap(8).child(box).child(buttons);
}

// Send in the theme's solid colour, Resolve as quiet text, as the Changes panel's comment bar has them.
function button(t, { id, label, primary }, onPress) {
  const base = div().id(id).h(28).px(primary ? 14 : 8).flex().flex_none().items_center().rounded(6).cursor_pointer()
    .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); onPress(cx); }).child(label);
  if (primary) return base.font_semibold().bg(t.solid).text_color(t.solid_foreground);
  return base.text_color(t.muted).hover((h) => h.bg(t.hover).text_color(t.foreground));
}
