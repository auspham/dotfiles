// A coordinator's Changes tab lists its children rather than the folder it runs in; this draws that list, those waiting for the user's review first.

import { div } from "gpui-kit";
import { v_flex } from "gpui-base";
import { run } from "herdr";
import { childrenOf, reviewQueue } from "./children.js";

/** One child's button, with its state chip when it has one. @param {object} t @param {import("./children.js").QueuedChild} k */
function childRow(t, k) {
  return div().id(`child-${k.address}`).px(8).h(26).flex().items_center().rounded(6).bg(t.raised).cursor_pointer()
    .hover((h) => h.bg(t.hover)).text_color(t.foreground).on_click(() => run("agent.focus", { terminal: k.address }))
    .child(div().flex_1().min_w(0).truncate().child(`${k.task}${k.branch ? " on " + k.branch : ""}`))
    .when(Boolean(k.chip), (e) => e.child(div().flex_none().px(6).h(18).flex().items_center().rounded(5).bg(t.ansi2 + "26").text_size(10.5).font_semibold().text_color(t.ansi2).child(k.chip)));
}

/** A small link-like button. @param {object} t @param {string} id @param {string} label @param {() => void} onClick */
function link(t, id, label, onClick) {
  return div().id(id).text_size(11).text_color(t.accent).cursor_pointer().hover((h) => h.text_color(t.foreground)).on_click(onClick).child(label);
}

/** Back to the children list from the coordinator's folder changes. @param {object} t @param {() => void} onClick */
export const childrenLink = (t, onClick) => link(t, "show-children", "Show children", onClick);

/** The "needs you" list and one button per child, with a link to the coordinator's folder changes, or null when the focused terminal is not a coordinator. @param {() => void} onFolder */
export function coordinatorNote(t, all, focusedAddress, onFolder) {
  const me = all.find((x) => x.address === focusedAddress);
  if (me?.labels?.role !== "coordinator") return null;
  const kids = childrenOf(all, focusedAddress);
  const folder = link(t, "show-folder", "Show folder changes", onFolder);
  if (!kids.length) return v_flex().gap(6).p(8).child(div().text_color(t.dim).child("The coordinator has no children yet.")).child(folder);
  const queue = reviewQueue(kids);
  return v_flex().gap(6).p(8)
    .child(div().text_color(t.dim).child("Open a child to see its changes."))
    .child(div().font_semibold().text_color(queue.waiting.length ? t.blocked : t.dim).child(queue.heading))
    .children(queue.waiting.map((k) => childRow(t, k)))
    .when(queue.rest.length > 0, (e) => e.child(div().text_color(t.dim).child("Other children")))
    .children(queue.rest.map((k) => childRow(t, k)))
    .child(folder);
}
