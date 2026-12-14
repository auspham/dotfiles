// Agents in grouped or priority views; parents take their most urgent sub-agent's place.

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { agents, appHome, readTextFile, nextCommand, terminals, panes, focused, spaces, run, exec, notify, theme, shared, setShared, setAgentOrder, openOverlay, closeOverlay, props, window, layout } from "herdr";

import { ARCHIVE_FILE, parseArchived, splitArchived } from "./archive.js";
import { archivedSection } from "./archive_view.js";
import { parentOf, isLent, displayName, lentNote } from "./parents.js";
import { reviewState } from "./review.js";
import { showAgent } from "./focus.js";
import { shortId } from "./ids.js";
import { liveChildren, closeToast } from "./close.js";

/** Shows an agent's pane without moving the zoom of its tab onto it. */
const focusAgent = (pane) => { for (const [command, args] of showAgent(pane, panes(), spaces())) run(command, args); };

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The sidebar's rail goes by its width, not a flag: dragging its edge narrows it too.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

// To the rail (on macOS wide enough for the traffic lights), or back to the width it had.
function toggleSidebar() {
  const width = find(layout(), "sidebar")?.size?.px;
  if (!narrow()) setShared("sidebar.width", width);
  // Mods edited before the rail went by width still read the flag.
  setShared("sidebar.collapsed", !narrow());
  run("layout.resize", { id: "sidebar", px: narrow() ? (shared("sidebar.width") ?? 268) : window()?.platform === "macos" ? 76 : 44 });
}

// Drops what an agent puts before its title: a status glyph or spinner and the separator
// after it ("✦  Working", "⠋ - Thinking"), and Codex's blinking "[ ! ] " / "[ . ] " mark.
// Stops at an opening bracket or quote, so a title that starts with one ("[web] login") keeps it.
const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").replace(/^\[ [!.] \] /, "").trim();

function leadPanes(all) {
  const leads = new Map();
  for (const p of all) {
    if (!p.terminal) continue;
    const current = leads.get(p.tab);
    // First agent, else first focused terminal, else first terminal in the tab.
    if (!current || (!current.program?.agent && (p.program?.agent || (!current.focused && p.focused)))) leads.set(p.tab, p);
  }
  return leads;
}

function title(tab, l) {
  const prog = l?.program?.name;
  const live = clean(l?.title);
  // clean() would strip a path's leading ~ or /: test the title with only its status glyph gone.
  const path = /^[~/]|^[A-Za-z]:\\/.test((l?.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== (l?.terminal ?? l?.address) && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== l?.program?.key;
  return (tab.name === prog || !tab.named) && telling ? live : tab.name;
}
// Waiting on the user's review needs them as much as blocked does.
const RANK = { blocked: 4, review: 4, done: 3, working: 2, idle: 1 };
// A sub-agent without a pane isn't in agents(): its raw word, error counting as
// blocked. It's never done: it reports to its parent, and the parent's done is the news.
const kidStatus = (k, listed) => {
  const s = listed.get(k.address) ?? k.status;
  return reviewState(k, s === "error" ? "blocked" : s === "done" ? "idle" : s);
};
const SORTS = [
  { id: "priority", label: "Priority", icon: "clock" },
  { id: "grouped", label: "Grouped by space", icon: "layers" },
  { id: "tree", label: "Tree by space", icon: "git-branch" },
];
const sortOf = () => SORTS.find((s) => s.id === shared("agents.sort")) ?? SORTS.find((s) => s.id === "tree");
const SECTION = { 4: "Needs you", 3: "Done", 2: "Working", 1: "Idle" };
const SECTION_STATUS = { 4: "blocked", 3: "done", 2: "working" };

function duration(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

// The agent's icon from the app's program table: a one-color glyph or a picture.
function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

export default class Agents extends View {
  init(_props, cx) {
    if (props()?.sortMenu) return;
    this.handle = cx.focus_handle();
    this.scroll = ScrollHandle.new();
    this.reveal = false;
    this.hadFocus = false;
    cx.timer.every(200, (cx) => { const on = this.holds(); if (on !== this.hadFocus) { this.hadFocus = on; cx.notify(); } });
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (c === "focus") { this.handle.focus(); setShared("nav.focus", "agents"); }
        // From my-menu, which closes before hcoord is done, so the result is shown from here.
        else if (c.startsWith("close-coordinator:")) this.closeCoordinator(c.slice("close-coordinator:".length), cx);
        cx.notify();
      }
    });
    this.folded = new Set();
    // Each agent's last state and when it changed (ms), kept across restarts.
    try { this.changed = JSON.parse(localStorage.getItem("changed") ?? "{}"); } catch { this.changed = {}; }
    if (!this.changed || typeof this.changed !== "object" || Array.isArray(this.changed)) this.changed = {};
    try { this.pendingPins = JSON.parse(localStorage.getItem("pins") ?? "[]"); } catch { this.pendingPins = []; }
    if (!Array.isArray(this.pendingPins)) this.pendingPins = [];
    if (!this.pendingPins.length) localStorage.removeItem("pins");
    this.migratingPins = new Set();
    cx.timer.every(30000, (cx) => cx.notify());
    try { this.recent = JSON.parse(localStorage.getItem("recent") ?? "[]"); } catch { this.recent = []; }
    if (!Array.isArray(this.recent)) this.recent = [];
    this.recent = this.recent.filter((e, i, all) => all.findIndex((x) => x.addr === e.addr) === i);
    this.lastStatus = new Map(); this.gone = new Map(); this.bootAt = Date.now();
    cx.timer.every(500, (cx) => this.trackEvents(cx));
    this.archived = new Set();
    try { this.archivedOpen = localStorage.getItem("archivedOpen") === "1"; } catch { this.archivedOpen = false; }
    const load = (cx) => cx.spawn(async (cx) => { this.archived = parseArchived(await readTextFile(`${appHome()}/${ARCHIVE_FILE}`).catch(() => null)); cx.notify(); });
    load(cx);
    cx.timer.every(3000, (cx) => load(cx));
  }

  // Stamps agents whose state changed. Done and idle count as one: looking at a
  // finished agent turns done into idle, and looking isn't the agent doing anything.
  track(list, now) {
    let dirty = false;
    for (const a of list) {
      const s = a.status === "done" ? "idle" : a.status;
      if (this.changed[a.address]?.s === s) continue;
      this.changed[a.address] = { s, at: now };
      dirty = true;
    }
    if (!dirty) return;
    // Gone and old: the list alone is empty right after a start.
    const listed = new Set(list.map((a) => a.address));
    for (const [k, c] of Object.entries(this.changed)) if (!listed.has(k) && now - c.at > 30 * 86400000) delete this.changed[k];
    localStorage.setItem("changed", JSON.stringify(this.changed));
  }

  // Keep offline pins until their terminal returns, and keep each pending until
  // core echoes the label so a failed write doesn't erase the old pin.
  migratePins(all) {
    const listed = new Map(all.filter((t) => t.state === "live").map((t) => [t.address, t]));
    const pending = this.pendingPins.filter((address) => {
      const terminal = listed.get(address);
      if (!terminal) return true;
      if (terminal.labels?.["herdr.pinned"]) return false;
      if (!this.migratingPins.has(address)) {
        this.migratingPins.add(address);
        run("terminal.pin", { terminal: address, pinned: true });
      }
      return true;
    });
    if (pending.length === this.pendingPins.length) return;
    this.pendingPins = pending;
    if (pending.length) localStorage.setItem("pins", JSON.stringify(pending));
    else localStorage.removeItem("pins");
  }

  since(a) {
    return this.changed[a.address]?.at ?? 0;
  }

  rank(a) {
    return RANK[a.status] ?? 0;
  }

  sortMenu(t) {
    const on = sortOf().id;
    return v_flex()
      .w_full()
      .p(5)
      .bg(t.popover)
      .text_size(12.8)
      .child(div().px(8).pt(4).pb(6).text_size(11).text_color(t.dim).child("Sort agents"))
      .children(SORTS.map((s) => h_flex()
        .id(`sort-${s.id}`)
        .h(31)
        .px(8)
        .gap(9)
        .rounded(7)
        .items_center()
        .text_color(t.foreground)
        .hover((el) => el.bg(t.hover))
        .on_click(() => {
          setShared("agents.sort", s.id);
          closeOverlay(props().overlay);
        })
        .child(svg(`mods/workspace-chrome/${s.icon}.svg`).size(14).flex_none().text_color(t.muted))
        .child(div().flex_1().child(s.label))
        .when(s.id === on, (el) => el.child(svg("mods/workspace-chrome/check.svg").size(14).flex_none().text_color(t.foreground)))));
  }

  // Remembers when an agent starts needing you or finishes, until you deal with it, so a glance shows who to go to.
  trackEvents(cx) {
    const now = Date.now();
    let dirty = false;
    const open = (addr, kind) => this.recent.find((e) => e.addr === addr && e.kind === kind && e.state === "open");
    const close = (addr, kind) => { for (const e of this.recent) if (e.addr === addr && e.kind === kind && e.state === "open") { e.state = "seen"; e.closed = now; dirty = true; } };
    // One entry per agent: its newest event replaces the older ones.
    const add = (e) => { this.recent = [e, ...this.recent.filter((x) => x.addr !== e.addr)]; dirty = true; };
    const list = agents(), present = new Set(list.map((a) => a.address));
    for (const a of list) {
      const before = this.lastStatus.get(a.address);
      this.lastStatus.set(a.address, a.status);
      if (before === a.status) continue;
      if ((a.status === "blocked" || a.status === "done") && !open(a.address, a.status)) {
        add({ id: `${a.address}:${a.status}:${now}`, addr: a.address, kind: a.status, at: now, state: "open", name: a.space_name || a.address });
      }
      // Finished while you were looking: the app skips "done", so note it straight away as already seen.
      if (before === "working" && a.status === "idle") {
        add({ id: `${a.address}:done:${now}`, addr: a.address, kind: "done", at: now, state: "seen", closed: now, name: a.space_name || a.address });
      }
      if (before === "blocked" && a.status !== "blocked") close(a.address, "blocked");
      if (before === "done" && a.status !== "done") close(a.address, "done");
    }
    // An agent whose terminal is gone takes its entries with it, once it has stayed gone a few ticks (a restart briefly looks the same).
    const live = new Set(terminals().filter((t) => t.state === "live").map((t) => t.address));
    for (const addr of new Set(this.recent.map((e) => e.addr))) {
      if (live.has(addr) || present.has(addr)) { this.gone.delete(addr); continue; }
      const ticks = (this.gone.get(addr) ?? 0) + 1;
      this.gone.set(addr, ticks);
      if (ticks >= 6 && now - this.bootAt > 5000) { this.recent = this.recent.filter((e) => e.addr !== addr); this.gone.delete(addr); this.lastStatus.delete(addr); dirty = true; }
    }
    if (this.recent.length > 40) { this.recent.length = 40; dirty = true; }
    if (!dirty) return;
    try { localStorage.setItem("recent", JSON.stringify(this.recent)); } catch { /* storage can be unavailable */ }
    cx.notify();
  }

  clearRecent(cx) {
    this.recent = this.recent.filter((e) => e.state === "open");
    try { localStorage.setItem("recent", JSON.stringify(this.recent)); } catch { /* storage can be unavailable */ }
    cx.notify();
  }

  goTo(e, agent, cx) {
    if (agent) focusAgent(agent.pane);
    e.state = "seen"; e.closed = Date.now();
    try { localStorage.setItem("recent", JSON.stringify(this.recent)); } catch { /* storage can be unavailable */ }
    cx.notify();
  }

  closeCoordinator(addr, cx) {
    cx.spawn(async () => {
      const r = await exec("hcoord", ["close", addr], { timeout: 120000 }).catch((e) => ({ code: 1, stdout: "", stderr: String(e) }));
      notify(closeToast(r));
    });
  }

  peek(addr) {
    run("terminal.peek", { terminal: addr });
  }

  // Live sub-agents of `addr`, depth first, each with the tree lines in front of it.
  tree(all, addr, lead = []) {
    const kids = all.filter((k) => parentOf(k) === addr && k.state === "live");
    return kids.flatMap((k, i) => {
      const last = i === kids.length - 1;
      return [
        { t: k, lines: [...lead, last ? "└" : "├"] },
        ...this.tree(all, k.address, [...lead, last ? "" : "│"]),
      ];
    });
  }

  subRow(t, s, shown, compact) {
    const k = s.t;
    const st = kidStatus(k, this.listed);
    const pic = icon(k.program, 14, t.foreground);
    const on = k.address === shown;
    // 14 puts the elbow under the middle of the parent's icon (row px 8 + half of the 14px icon).
    const SUB_INDENT = 14;
    return h_flex()
      .id(`sub-${k.address}`)
      .pl(SUB_INDENT)
      .pr(8)
      .rounded(8)
      .h(26)
      .flex_none()
      .gap(0)
      .items_center()
      .text_size(12.5)
      .when(on, (el) => el.bg(t.raised))
      .hover((s) => s.bg(t.hover))
      .on_click(() => (this.listed.has(k.address) ? run("pane.focus", { terminal: k.address }) : this.peek(k.address)))
      // A lead column is 20 wide (elbow 13 + half an icon), so a deeper elbow sits under its own parent's icon too.
      .children(s.lines.map((l, i) => div().self_start().mt(-4).w(i < s.lines.length - 1 ? 16 : 9).h(17).mr(4).flex_none()
        .when(Boolean(l), el => el.border_l(1.5).border_color(t.input))
        .when(l === "└" || l === "├", el => el.border_b(1.5).rounded_bl(6))))
      .when(Boolean(pic), el => el.child(div().mr(8).child(pic)))
      .child(div().flex_none().mr(5).text_color(t.accent).child(shortId(k.address)))
      .child(div().flex_1().truncate().text_color(on ? t.foreground : t.muted).child(s.name))
      .when(Boolean(s.lent), el => el.child(div().id(`lent-${k.address}`).flex_none().mr(6).px(4).h(14).rounded(4).bg(t.dim + "26").text_size(9.5).text_color(t.dim).flex().items_center().tooltip(s.lent).child("lent")))
      .child(this.status(t, { status: st }, compact));
  }

  // Tree view: the state as a word beside its marker, so it reads without learning the icons.
  statusLabeled(t, a) {
    if (a.status === "blocked" || a.status === "review") return this.status(t, a);
    const color = a.status === "idle" ? t.dim : t[a.status];
    return h_flex().flex_none().gap(5).items_center()
      .child(div().text_size(11).text_color(color).when(a.status !== "idle", (el) => el.font_medium()).child(a.status))
      .child(this.status(t, a));
  }

  // compact: a ! for blocked where a header already says "Needs you".
  status(t, a, compact = false) {
    const color = t[a.status] ?? t.dim;
    if (a.status === "working") return svg("mods/workspace-chrome/spinner.svg").size(12).mx(1).flex_none().text_color(t.working).spin(900);
    if (a.status === "blocked" && compact) return div().size(14).flex_none().rounded(4).bg(t.blocked + "26").text_size(10.5).font_bold().text_color(t.blocked).flex().items_center().justify_center().child("!");
    if (a.status === "blocked") return div().flex_none().px(6).h(18).rounded(5).bg(t.blocked + "26").text_size(10.5).font_semibold().text_color(t.blocked).flex().items_center().child("Needs you");
    if (a.status === "review") return div().flex_none().px(6).h(18).rounded(5).bg(t.blocked + "26").text_size(10.5).font_semibold().text_color(t.blocked).flex().items_center().child("Review");
    // Idle: a ring; done: a dot.
    if (a.status === "idle") return div().size(7).mx(3).flex_none().rounded(4).border(1.5).border_color(t.idle ?? t.dim);
    return div().size(7).mx(3).flex_none().rounded(4).bg(a.status === "done" ? color : t.dim + "00");
  }

  toggleArchived(cx) {
    this.archivedOpen = !this.archivedOpen;
    try { localStorage.setItem("archivedOpen", this.archivedOpen ? "1" : "0"); } catch { /* storage can be unavailable */ }
    cx.notify();
  }

  holds() { return this.handle.is_focused() && shared("nav.focus") === "agents"; }

  render(cx) {
    const t = theme();
    if (props()?.sortMenu) return this.sortMenu(t);
    const collapsed = narrow();
    const sort = sortOf();
    const { live, hidden } = splitArchived(agents(), this.archived);
    let list = live;
    this.order = [];
    this.listed = new Map(list.map((a) => [a.address, a.status]));
    const all = terminals();
    this.migratePins(all);
    const roles = new Map(all.map((x) => [x.address, x.labels?.role]));
    const byAddr = new Map(all.map((x) => [x.address, x]));
    const own = (a) => reviewState(byAddr.get(a.address), a.status);
    const shown = focused()?.agent;
    const now = Date.now();
    this.track(list, now);
    // A kept sub-agent (one with a pane) is in agents() too: where a tree shows
    // it, it gets no row of its own, unless it's pinned.
    const nested = new Set(collapsed ? [] : list.flatMap((a) => this.tree(all, a.address).map((s) => s.t.address)));
    list = list.filter((a) => a.pinned || !nested.has(a.address));
    const tabCounts = new Map();
    for (const a of list) tabCounts.set(a.tab, (tabCounts.get(a.tab) ?? 0) + 1);
    const byPriority = sort.id === "priority";
    const asTree = sort.id === "tree";
    const urgency = new Map(list.map((a) => [a.address, Math.max(RANK[own(a)] ?? 0, ...this.tree(all, a.address).map((s) => RANK[kidStatus(s.t, this.listed)] ?? 0))]));
    const rankOf = (a) => urgency.get(a.address);
    if (byPriority) list = [...list].sort((x, y) => rankOf(y) - rankOf(x) || this.since(y) - this.since(x) || y.seq - x.seq);
    const pinned = list.filter((a) => a.pinned);
    const rest = list.filter((a) => !a.pinned);
    list = [...pinned, ...rest];
    setAgentOrder(list.map((a) => a.address));

    const owner = new Map();
    const withKids = (a, i) => {
      const subs = collapsed ? [] : this.tree(all, a.address);
      const r = row(a, i, subs);
      owner.set(r, a.address);
      if (this.folded.has(a.address)) return [r];
      return [r, ...subs.map((s) => this.subRow(t, { ...s, name: displayName(s.t, labels), lent: isLent(s.t) ? lentNote(s.t, all, labels) : null }, shown, byPriority))];
    };

    // Tree view: a rail down the left of a space's agents, an elbow on the last one, the rail carried past an agent's sub-agents.
    const RAIL = 1.5;
    const gutter = (kind) => h_flex().w(22).flex_none().ml(14).items_stretch()
      .when(kind === "branch", (el) => el.child(div().w(RAIL).flex_none().bg(t.input)).child(div().w(9).h(RAIL).mt(15).flex_none().self_start().bg(t.input)))
      .when(kind === "elbow", (el) => el.child(div().w(10).h(16).flex_none().self_start().border_l(RAIL).border_b(RAIL).border_color(t.input).rounded_bl(6)))
      .when(kind === "pass", (el) => el.child(div().w(RAIL).flex_none().bg(t.input)));
    const treeRows = (members, extra = []) => {
      const groups = [...members.map((a, idx) => withKids(a, idx)), ...extra.map((el) => [el])];
      return groups.flatMap((els, idx) => {
        const last = idx === groups.length - 1;
        return els.map((el, n) => {
          const wrapped = h_flex().w_full().flex_none().items_stretch()
            .child(gutter(n === 0 ? (last ? "elbow" : "branch") : (last ? "blank" : "pass")))
            .child(div().flex_1().min_w(0).child(el));
          if (owner.has(el)) owner.set(wrapped, owner.get(el));
          return wrapped;
        });
      });
    };

    // The fold chevron; folded, the count too, colored by the most urgent one.
    const fold = (a, subs) => {
      const sts = subs.map((s) => kidStatus(s.t, this.listed));
      const top = sts.reduce((m, s) => ((RANK[s] ?? 0) > (RANK[m] ?? 0) ? s : m), null);
      const open = !this.folded.has(a.address);
      return div()
        .id(`fold-${a.address}`)
        .h(18)
        .px(3)
        .gap(3)
        .flex()
        .items_center()
        .rounded(4)
        .text_size(11)
        .text_color(open ? t.dim : (t[top === "review" ? "blocked" : top] ?? t.dim))
        .cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_click((_e, cx) => {
          cx.stop_propagation();
          open ? this.folded.add(a.address) : this.folded.delete(a.address);
          cx.notify();
        })
        .child(svg(`mods/workspace-chrome/chevron-${open ? "down" : "right"}.svg`).size(11).flex_none())
        .when(!open, (el) => el.child(String(subs.length)));
    };

    // A row reads "space \u00b7 detail": the detail is a tab someone named or the
    // agent's own title, never an automatic tab number unless two rows would
    // otherwise read the same.
    // Read the pane snapshot once: every host read copies the whole list into JS.
    const leads = leadPanes(panes());
    const tabs = new Map(spaces().flatMap(s => s.tabs).map(tab => [tab.id, tab]));
    const labels = new Map(live.map(a => {
      const tab = tabs.get(a.tab);
      const many = tabCounts.get(a.tab) > 1;
      return [a.address, tab ? title(many ? { ...tab, named: false } : tab, many ? a : leads.get(a.tab)) : (a.title || a.program?.name || "")];
    }));
    const label = (a) => labels.get(a.address);
    const detail = new Map(list.map(a => [a.address, /^\d+$/.test(label(a)) ? null : label(a)]));
    const seen = {};
    for (const a of list) { const k = `${a.space_name}\u0000${detail.get(a.address) ?? ""}`; seen[k] = (seen[k] ?? 0) + 1; }
    for (const a of list) {
      if (detail.get(a.address) == null && seen[`${a.space_name}\u0000`] > 1) detail.set(a.address, label(a));
    }

    const row = (a, i, subs = []) => {
      const pic = icon(a.program, 16, t.foreground);
      const more = detail.get(a.address);
      // An agent on another machine (`vps/t7`) says which.
      this.order.push(a.address);
      const machine = a.address.includes("/") ? a.address.split("/")[0] : null;
      if (collapsed) {
        return h_flex()
          .id(`ag-${a.address}`)
          .h(26)
          .px(8)
          .flex_none()
          .items_center()
          .gap(4)
          .hover((s) => s.bg(t.hover))
          .on_click(() => focusAgent(a.pane))
          .child(div().flex_1().min_w(0).whitespace_nowrap().text_right().text_color(t.muted).child(String(i + 1)))
          .child(h_flex().w(14).flex_none().items_center().justify_center().child(this.status(t, a, true)));
      }
      const when = this.since(a);
      const shownAs = asTree && own(a) === "review" ? { ...a, status: "review" } : asTree && rankOf(a) === RANK.blocked ? { ...a, status: "blocked" } : a;
      const idle = a.status === "idle" && !a.focused;
      const isPinned = a.pinned;
      const pin = div()
        .id(`pin-${a.address}`)
        .flex_none()
        .p(2)
        .rounded(4)
        .text_color(t.dim)
        .cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .tooltip(isPinned ? "Unpin" : "Pin to the top")
        .on_click((_e, cx) => {
          cx.stop_propagation();
          run("terminal.pin", { terminal: a.address, pinned: !isPinned });
          // The row moves away from under the pointer, and no hover-out comes.
          this.hovered = null;
          cx.notify();
        })
        .child(svg(`mods/workspace-chrome/${isPinned ? "pin-off" : "pin"}.svg`).size(13));
      // Under a space header the space goes without saying; an automatic tab number says nothing.
      // Without a space header above (priority, pinned) the row names its space.
      const full = byPriority || (isPinned && !asTree);
      const name = full ? a.space_name || label(a) : more ?? (/^\d+$/.test(label(a)) ? a.program?.name || label(a) : label(a));
      return h_flex()
        .id(`ag-${a.address}`)
        .px(8)
        .h(30)
        .flex_none()
        .rounded(8)
        .items_center()
        .gap(9)
        .when(shownAs.status === "blocked" && asTree, (el) => el.bg(t.blocked + "1f"))
        .when(a.focused, (el) => el.bg(t.selected))
        .when(this.holds() && this.cur === a.address, (el) => el.border_1().border_color(t.accent))
        .cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .on_hover((on, cx) => {
          if (on) this.hovered = a.address;
          else if (this.hovered === a.address) this.hovered = null;
          cx.notify();
        })
        .on_click(() => focusAgent(a.pane))
        .when(roles.get(a.address) === "coordinator", (el) => el.on_mouse_down("right", (_e, cx) => {
          cx.stop_propagation();
          openOverlay({ mod: "my-menu", kind: "popup", width: 260, props: { tab: "coordinator", target: { terminal: a.address, agents: liveChildren(all, a.address) } } });
        }))
        .when(Boolean(pic), el => el.child(div().id(`agent-fold-${a.address}`)
          .when(subs.length > 0, el => el.on_click((_e, cx) => {
            cx.stop_propagation();
            this.folded.has(a.address) ? this.folded.delete(a.address) : this.folded.add(a.address);
            cx.notify();
          })).child(pic)))
        .child(h_flex().flex_1().min_w(0).gap(5).items_center()
          .child(div().flex_none().text_color(t.accent).child(shortId(a.address)))
          .child(div().min_w(0).max_w(full && more ? 120 : 200).truncate().text_color(idle ? t.muted : t.foreground).child(name))
          .when(full && Boolean(more), el => el.child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(`\u00b7 ${more}`)))
          .when(roles.get(a.address) === "coordinator", el => el.child(div().flex_none().px(5).h(16).rounded(4).bg(t.working + "26").text_size(10).font_semibold().text_color(t.working).flex().items_center().tooltip("Coordinator: launches and reviews the other agents in this space").child("Coordinator")))
          .when(isPinned, el => el.child(div().flex_none().tooltip("Pinned: stays at the top of its space").child(svg("mods/workspace-chrome/pin.svg").size(12).text_color(t.accent)))))
        .when(Boolean(machine), el => el.child(div().text_size(10).text_color(t.dim).child(machine)))
        .when(subs.length > 0, el => el.child(fold(a, subs)))
        .when(this.hovered === a.address, el => el.child(pin))
        .when(this.hovered !== a.address && Boolean(when) && !asTree, el => el.child(div().flex_none().text_size(11).text_color(t.dim).child(duration(now - when))))
        .child(asTree ? this.statusLabeled(t, shownAs) : this.status(t, a, byPriority && !isPinned));
    };

    // Groups in list order: spaces (grouped) or priority sections. Agents of a
    // space are next to each other in agents(), so neighbours make a group.
    const spaceOrder = new Map(spaces().map((sp, i) => [sp.id, i]));
    const bySpace = () => {
      const found = new Map();
      for (const a of list) {
        if (!found.has(a.space)) found.set(a.space, { id: `sp-${a.space}`, label: a.space_name || "", status: null, members: [] });
        found.get(a.space).members.push(a);
      }
      const byUrgency = (x, y) => Number(y.pinned) - Number(x.pinned) || rankOf(y) - rankOf(x) || this.since(y) - this.since(x);
      return [...found.entries()].sort(([x], [y]) => (spaceOrder.get(x) ?? 0) - (spaceOrder.get(y) ?? 0)).map(([, g]) => ({ ...g, members: g.members.sort(byUrgency) }));
    };
    const groups = asTree ? bySpace() : pinned.length ? [{ id: "pinned", label: "Pinned", status: null, members: pinned }] : [];
    for (const a of asTree ? [] : rest) {
      const r = rankOf(a) || RANK.idle;
      const id = byPriority ? `sec-${r}` : `sp-${a.space}`;
      if (groups.at(-1)?.id === id) groups.at(-1).members.push(a);
      else groups.push({ id, label: byPriority ? SECTION[r] : a.space_name || "", status: byPriority ? SECTION_STATUS[r] : null, members: [a] });
    }

    // A group's header; it folds the group. Folded, it says how many and the most urgent state.
    const header = (g) => {
      const open = !this.folded.has(g.id);
      const top = g.members.reduce((m, a) => ((RANK[a.status] ?? 0) > (RANK[m] ?? 0) ? a.status : m), null);
      return h_flex()
        .id(g.id)
        .px(8)
        .pt(8)
        .h(30)
        .flex_none()
        .gap(6)
        .items_center()
        .text_size(11)
        .font_medium()
        .cursor_pointer()
        .hover((s) => s.text_color(t.foreground))
        .on_click((_e, cx) => {
          open ? this.folded.add(g.id) : this.folded.delete(g.id);
          cx.notify();
        })
        .when(asTree, (el) => el.child(svg(`mods/workspace-chrome/chevron-${open ? "down" : "right"}.svg`).size(11).flex_none().text_color(t.dim)))
        .child(div().truncate().text_color(t[g.status] ?? t.dim).when(asTree, (el) => el.text_color(t.muted)).child(g.label))
        .when(byPriority || asTree || !open, (el) => el.child(div().text_color(t.dim).child(String(g.members.length))))
        .child(div().flex_1())
        .when(!open || asTree, (el) => el
          .when(!byPriority && !open && top && top !== "idle", (el) => el.child(this.status(t, { status: top }, true)))
          .when(!asTree, (el) => el.child(svg("mods/workspace-chrome/chevron-right.svg").size(11).flex_none().text_color(t.dim))));
    };
    // Tree view: how many of a space's agents are in each state, most urgent first.
    const STATE_LABEL = [["blocked", "needs you"], ["done", "done"], ["working", "working"], ["idle", "idle"]];
    const summary = (g) => {
      const counts = new Map();
      for (const a of g.members) {
        const st = urgency.get(a.address) === RANK.blocked ? "blocked" : a.status;
        counts.set(st, (counts.get(st) ?? 0) + 1);
      }
      const parts = STATE_LABEL.filter(([st]) => counts.has(st));
      return h_flex().id(`sum-${g.id}`).pl(34).pr(8).h(18).flex_none().gap(6).items_center().text_size(11)
        .children(parts.flatMap(([st, label], i) => [
          ...(i ? [div().text_color(t.dim).child("\u00b7")] : []),
          div().text_color(st === "idle" ? t.dim : t[st]).when(st !== "idle", (el) => el.font_medium()).child(`${counts.get(st)} ${label}`),
        ]));
    };
    const rows = collapsed
      ? list.flatMap(withKids)
      : groups.flatMap((g) => [header(g), ...(asTree ? [summary(g)] : []), ...(this.folded.has(g.id) ? [] : asTree && g.id !== "pinned" ? treeRows(g.members) : g.members.flatMap(withKids))]);

    if (this.reveal) {
      this.reveal = false;
      const at = rows.findIndex((el) => owner.get(el) === this.cur);
      if (at >= 0) this.scroll.scroll_to_item(at);
    }

    const byAddress = new Map(live.map((a) => [a.address, a]));
    const quiet = new Set(hidden.map((a) => a.address));
    const recent = this.recent.filter((e) => !quiet.has(e.addr));
    const open = recent.filter((e) => e.state === "open"), closed = recent.filter((e) => e.state !== "open");
    const events = [...open.slice(0, 6), ...closed.slice(0, Math.max(0, 8 - Math.min(open.length, 6)) ? 3 : 0)].slice(0, 8);
    this.order = [...events.map((e) => `recent:${e.id}`), ...this.order];
    const recentEl = v_flex().flex_none().px(8).pb(6).border_b(1).border_color(t.border)
      .child(h_flex().h(28).px(8).items_center().text_size(11.5).font_medium().text_color(t.dim)
        .child(div().child(open.length ? `Recent \u00b7 ${open.length} to see` : "Recent"))
        .child(div().flex_1())
        .when(closed.length > 0, (el) => el.child(div().id("recent-clear").px(6).h(18).flex().items_center().rounded(4).text_size(11).cursor_pointer().hover((h) => h.bg(t.hover).text_color(t.foreground)).on_click((_e, cx) => this.clearRecent(cx)).child("Clear"))))
      .children(events.map((e) => {
        const agent = byAddress.get(e.addr), live = e.state === "open";
        const pic = agent ? icon(agent.program, 14, t.foreground) : null;
        const label = agent ? `${agent.space_name || e.name} \u00b7 ${clean(agent.title) || agent.program?.name || agent.address}` : e.name;
        const chip = e.kind === "blocked"
          ? div().flex_none().px(6).h(18).flex().items_center().rounded(5).text_size(10.5).font_semibold().bg(live ? t.blocked + "26" : t.raised).text_color(live ? t.blocked : t.dim).child(live ? "needs you" : "answered")
          : h_flex().flex_none().gap(5).items_center().text_size(11).text_color(live ? t.done : t.dim).child(live ? "finished" : "seen").when(live, (el) => el.child(div().size(6).rounded(3).bg(t.done)));
        return h_flex().id(`recent-${e.id}`).h(28).flex_none().px(8).gap(8).rounded(7).items_center().cursor_pointer().hover((h) => h.bg(t.hover))
          .when(this.holds() && this.cur === `recent:${e.id}`, (el) => el.border_1().border_color(t.accent))
          .on_click((_e, cx) => this.goTo(e, agent, cx))
          .child(div().w(14).flex_none().when(Boolean(pic), (el) => el.child(pic)))
          .child(div().flex_1().min_w(0).truncate().text_color(live ? t.foreground : t.dim).child(label))
          .child(chip)
          .child(div().w(28).flex_none().text_right().text_size(11).text_color(t.dim).child(duration(Date.now() - e.at)));
      }));

    return v_flex()
      
      .track_focus(this.handle).on_key_down((e, cx) => {
        if (e.modifiers.control || e.modifiers.alt || e.modifiers.shift) return;
        const order = this.order ?? [];
        const at = order.indexOf(this.cur);
        const step = { down: 1, j: 1, up: -1, k: -1 }[e.key];
        if (step) {
          this.cur = order[Math.max(0, Math.min(order.length - 1, at < 0 ? (step > 0 ? 0 : order.length - 1) : at + step))];
          this.reveal = true;
        }
        else if ((e.key === "enter" || e.key === "space") && this.cur) {
          const ev = this.recent.find((x) => `recent:${x.id}` === this.cur);
          if (ev) this.goTo(ev, agents().find((a) => a.address === ev.addr), cx);
          else focusAgent(agents().find((a) => a.address === this.cur)?.pane);
        }
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .size_full()
      .min_h(0)
      .bg(t.chrome)
      .border_t(1)
      .border_color(t.border)
      .text_size(13)
      .when(!collapsed, (el) =>
        el.child(
          h_flex()
            .px(16)
            .h(41)
            .pt(14)
            .pb(5)
            .flex_none()
            .items_center()
            .justify_between()
            .child(div().text_size(11.5).font_medium().px(7).py(2).rounded(5).when(this.holds(), (h) => h.bg(t.accent + "30")).text_color(this.holds() ? t.accent : t.dim).child("Agents"))
            .child(
              div()
                .id("ag-sort")
                .p(3)
                .rounded(4)
                .cursor_pointer()
                .text_size(11)
                .text_color(t.dim)
                .hover((s) => s.bg(t.hover).text_color(t.foreground))
                .on_click(() => openOverlay({ mod: "my-agents", kind: "popup", width: 200, height: 172, props: { sortMenu: true } }))
                .tooltip(`Sort agents: ${sort.label}`)
                .child(svg(`mods/workspace-chrome/${sort.icon}.svg`).size(14)),
            ),
        ),
      )
      .when(!collapsed && events.length > 0, (el) => el.child(recentEl))
      .when(list.length === 0 && !collapsed, (el) =>
        el.child(div().px(12).text_size(12).text_color(t.dim).child("No agent status yet. Agents show up here when they report their status. Older versions and agents inside tmux may not.")),
      )
      .child(v_flex().id("ag-list").flex_1().min_h(0).px(collapsed ? 0 : 8).overflow_y_scrollbar().mode("always").track_scroll(this.scroll).children(rows)
        .when(hidden.length > 0 && !collapsed, (el) => el.child(archivedSection(t, hidden, this.archivedOpen, (cx) => this.toggleArchived(cx)))))
      .when(collapsed, (el) =>
        el.child(
          h_flex()
            .h(28)
            .items_center()
            .justify_center()
            .child(
              div()
                .id("collapse")
                .text_size(13)
                .text_color(t.dim)
                .hover((s) => s.text_color(t.foreground))
                .on_click(toggleSidebar)
                .child("»"),
            ),
        ),
      );
  }
}
