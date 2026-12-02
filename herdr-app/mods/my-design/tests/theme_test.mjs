import assert from "node:assert/strict";
import { darkColor, chooseDark, herdrDark, isThemeKey } from "../theme.js";

// Inputs and outputs of Excalidraw's dark filter (invert 93%, hue-rotate 180deg).
assert.equal(darkColor("#ffffff"), "#121212", "white becomes Excalidraw's dark canvas");
assert.equal(darkColor("#1e1e1e"), "#d3d3d3", "the default ink becomes light grey");
assert.equal(darkColor("#e03131"), "#ff8383", "red stays red and turns lighter");
assert.equal(darkColor("#ffffff80"), "#12121280", "an alpha is kept");
assert.equal(darkColor("transparent"), "transparent", "a colour that is not hex is left as it is");

assert.equal(chooseDark(undefined, true), true, "with no pick the pane follows a dark Herdr");
assert.equal(chooseDark(null, false), false, "with no pick the pane follows a light Herdr");
assert.equal(chooseDark("light", true), false, "a pick of light wins over a dark Herdr");
assert.equal(chooseDark("dark", false), true, "a pick of dark wins over a light Herdr");
assert.equal(chooseDark("blue", true), true, "an unknown pick counts as none");

const key = (key, modifiers) => ({ key, modifiers: { control: false, platform: false, alt: false, shift: false, function: false, ...modifiers } });
assert.equal(isThemeKey(key("d", { alt: true, shift: true })), true, "Alt+Shift+D switches the theme");
assert.equal(isThemeKey(key("D", { alt: true, shift: true })), true, "a capital D counts too");
assert.equal(isThemeKey(key("d", {})), false, "a bare D is the diamond tool, not the theme");
assert.equal(isThemeKey(key("d", { alt: true, shift: true, platform: true })), false, "Cmd+Alt+Shift+D is Herdr's split, not the theme");

const listed = [{ name: "paper", light: true }, { name: "graphite", light: false }];
assert.equal(herdrDark("graphite", listed, "#ffffff"), true, "a listed dark theme is dark whatever its background says");
assert.equal(herdrDark("paper", listed, "#101010"), false, "a listed light theme is light");
assert.equal(herdrDark("custom", listed, "#1a1b26"), true, "a theme that is not listed is judged by a dark background");
assert.equal(herdrDark(undefined, listed, "#fafafa"), false, "no name and a bright background is light");
assert.equal(herdrDark("custom", listed, undefined), false, "with nothing to go on it is light");
