// The properties panel on the left, drawn like Excalidraw's (sizes and colours from its stylesheets): the selection's style, or the next new element's while a drawing tool is on. Its changes go through the file's edit path.

import { div, svg } from "gpui-kit";
import { Slider, SliderTrack, SliderIndicator, SliderThumb, SliderState } from "gpui-base";
import { styleChanges, ROUNDED } from "./edit.js";
import { layerChanges } from "./order.js";
import { sharedStyle } from "./select.js";
import { ICONS, PICKED_BG, PICKED_INK, INK, HOVER_BG } from "./toolbar.js";

// Excalidraw's top row of picks for each.
const STROKES = ["#1e1e1e", "#e03131", "#2f9e44", "#1971c2", "#f08c00"];
const BACKGROUNDS = ["transparent", "#ffc9c9", "#b2f2bb", "#a5d8ff", "#ffec99"];
const WIDTHS = [{ value: 1, label: "Thin", icon: "stroke-width-thin" }, { value: 2, label: "Bold", icon: "stroke-width-bold" }, { value: 4, label: "Extra bold", icon: "stroke-width-extra-bold" }];
const STROKE_STYLES = [{ value: "solid", label: "Solid", icon: "stroke-style-solid" }, { value: "dashed", label: "Dashed", icon: "stroke-style-dashed" }, { value: "dotted", label: "Dotted", icon: "stroke-style-dotted" }];
const EDGES = [{ value: "sharp", label: "Sharp", icon: "edge-sharp" }, { value: "round", label: "Round", icon: "edge-round" }];
const LAYERS = [
  { value: "back", label: "Send to back", icon: "send-to-back" }, { value: "backward", label: "Send backward", icon: "send-backward" },
  { value: "forward", label: "Bring forward", icon: "bring-forward" }, { value: "front", label: "Bring to front", icon: "bring-to-front" },
];

// Which types show which section, from Excalidraw's comparisons.ts: a section shows when any selected element has it. Edges use ROUNDED, Opacity shows for all, Layers for a selection.
const HAS_STROKE = ["rectangle", "ellipse", "diamond", "freedraw", "arrow", "line", "text"];
const HAS_BACKGROUND = ["rectangle", "ellipse", "diamond", "line", "freedraw"];
const HAS_STROKE_WIDTH = ["rectangle", "ellipse", "diamond", "freedraw", "arrow", "line"];
const HAS_STROKE_STYLE = ["rectangle", "ellipse", "diamond", "arrow", "line"];
// The tools that draw an element of their own type.
const DRAWING_TOOLS = ["rectangle", "diamond", "ellipse", "arrow", "line", "freedraw", "text"];

const BUTTON_BG = "#f6f6f9";
const SWATCH_PICKED = "#4a47b1";
const SWATCH_OUTLINE = "#d6d6d6";
const CHECKER = "#e3e3e3";
const SLIDER_FILL = "#ccccff";
const SLIDER_THUMB = "#3d3d3d";

/** The opacity slider's state, made once in init: Excalidraw's 0 to 100 in steps of 10. A drag only redraws the readout; its release makes the edit. */
export function newOpacitySlider(pane) {
  const state = SliderState.new({ min: 0, max: 100, step: 10, value: 100 });
  state.on("change", (_value, cx) => cx.notify());
  state.on("release", (value, cx) => setStyle(pane, { opacity: value }, cx));
  return state;
}

/** Sets a field of the style for new elements, and of every selected element with its label. */
function setStyle(pane, change, cx) {
  pane.style = { ...pane.style, ...change };
  if (pane.selected.length && pane.scene) pane.doc.edit(pane.selected.flatMap((id) => styleChanges(pane.scene.raw, id, change)), cx);
  cx.notify();
}

function moveSelected(pane, move, cx) {
  if (!pane.selected.length || !pane.scene) return;
  pane.doc.edit(layerChanges(pane.scene.raw, pane.selected, move), cx, { ids: pane.selected, move });
  cx.notify();
}

/** The panel, or null when nothing is selected and no drawing tool is on. @param {import("./main.js").default} pane */
export function drawPanel(pane) {
  const selected = pane.scene ? pane.scene.raw.filter((e) => pane.selected.includes(e.id)) : [];
  const types = selected.length ? selected.map((e) => e.type) : DRAWING_TOOLS.includes(pane.tool) ? [pane.tool] : [];
  if (!types.length) return null;
  const has = (list) => types.some((type) => list.includes(type));
  const style = selected.length ? sharedStyle(selected, pane.style) : pane.style;
  syncOpacity(pane, style.opacity);
  const sections = [];
  if (has(HAS_STROKE)) sections.push(section("Stroke", STROKES.map((c) => swatch(`stroke-${c}`, c, sameColor(c, style.strokeColor), (cx) => setStyle(pane, { strokeColor: c }, cx))), 3));
  if (has(HAS_BACKGROUND)) sections.push(section("Background", BACKGROUNDS.map((c) => swatch(`background-${c}`, c, sameColor(c, style.backgroundColor), (cx) => setStyle(pane, { backgroundColor: c }, cx))), 3));
  if (has(HAS_STROKE_WIDTH)) sections.push(section("Stroke width", WIDTHS.map((o) => button(o, o.value === style.strokeWidth, (cx) => setStyle(pane, { strokeWidth: o.value }, cx)))));
  if (has(HAS_STROKE_STYLE)) sections.push(section("Stroke style", STROKE_STYLES.map((o) => button(o, o.value === style.strokeStyle, (cx) => setStyle(pane, { strokeStyle: o.value }, cx)))));
  if (has(ROUNDED)) sections.push(section("Edges", EDGES.map((o) => button(o, o.value === style.edges, (cx) => setStyle(pane, { edges: o.value }, cx)))));
  sections.push(section("Opacity", [opacitySlider(pane.opacity)]));
  if (selected.length) sections.push(section("Layers", LAYERS.map((o) => button(o, false, (cx) => moveSelected(pane, o.value, cx)))));
  // Presses anywhere on the panel stop here, so they never deselect, draw or open the menu on the canvas below.
  return div().id("panel").absolute().top(76).left(16).w(200).p(12).flex().flex_col().gap(8).rounded(8).bg("#ffffff").shadow_md()
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_mouse_down("right", (_e, cx) => cx.stop_propagation()).children(sections);
}

const sameColor = (a, b) => typeof b === "string" && a.toLowerCase() === b.toLowerCase();

// The slider keeps its own value: it is set only when the value it should show changes, so a drag in progress is left alone.
function syncOpacity(pane, value) {
  if (pane.opacityShown === value) return;
  pane.opacity.set_value(value);
  pane.opacityShown = value;
}

/** A small heading over a row of controls; Excalidraw spaces colour swatches 5 px apart (3 here between their 1 px rings) and buttons 8. */
function section(title, children, gap = 8) {
  return div().flex().flex_col().child(div().mb(4).text_size(12).text_color(INK).child(title))
    .child(div().flex().flex_wrap().gap(gap).children(children));
}

/** A 22 px colour swatch, ringed just outside when picked as in Excalidraw; transparent shows a checkerboard. */
function swatch(id, color, picked, onPress) {
  const transparent = color === "transparent";
  const checks = transparent ? [0, 1, 2, 3].map((i) => div().size(10).bg(i === 0 || i === 3 ? CHECKER : "#ffffff")) : [];
  const fill = div().size(22).flex().flex_wrap().overflow_hidden().rounded(4).bg(transparent ? "#ffffff" : color)
    .border(1).border_color(transparent ? SWATCH_OUTLINE : color).children(checks);
  return div().id(id).size(24).rounded(5).border(1).border_color(picked ? SWATCH_PICKED : "#ffffff").cursor_pointer()
    .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); onPress(cx); }).child(fill);
}

/** A 32 px button with a 16 px icon and its name in a tooltip. */
function button(option, picked, onPress) {
  return div().id(`prop-${option.icon}`).size(32).flex().items_center().justify_center().rounded(8).cursor_pointer()
    .bg(picked ? PICKED_BG : BUTTON_BG).hover((el) => el.bg(picked ? PICKED_BG : HOVER_BG)).tooltip(option.label)
    .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); onPress(cx); })
    .child(svg(`${ICONS}/${option.icon}.svg`).size(16).text_color(picked ? PICKED_INK : INK));
}

/** Excalidraw's range: a 4 px groove filled up to a 16 px thumb, with 0 and the value under it. */
function opacitySlider(state) {
  const groove = SliderIndicator.new(state).relative().w_full().h(4).rounded(2).bg(BUTTON_BG)
    .range_style((fill) => fill.rounded(2).bg(SLIDER_FILL))
    .child(SliderThumb.new(state).size(16).rounded(8).bg(SLIDER_THUMB).ml(-8));
  const slider = Slider.new(state).w_full().child(SliderTrack.new(state).flex().items_center().h(16).w_full().child(groove));
  const readout = div().flex().justify_between().text_size(12).text_color(INK).child("0").child(String(state.value()));
  return div().w_full().flex().flex_col().gap(4).child(slider).child(readout);
}
