// The pane's dark theme: Excalidraw's dark filter for the drawing and its dark island colours for the chrome. The file is never changed; only drawing maps colours. Pure: no herdr imports, so node can test it.

const INVERT = 0.93;
// CSS hue-rotate(180deg): the matrix's cos is -1 and sin is 0.
const HUE_180 = [[-0.574, 1.43, 0.144], [0.426, 0.43, 0.144], [0.426, 1.43, -0.856]];

const hex2 = (n) => Math.round(Math.min(1, Math.max(0, n)) * 255).toString(16).padStart(2, "0");

/** Excalidraw's applyDarkModeFilter (invert 93% then hue-rotate 180deg) on a #rrggbb or #rrggbbaa colour; anything else is returned as it is. */
export function darkColor(color) {
  if (!/^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(color)) return color;
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
  // Rounded between the two steps, as Excalidraw does.
  const inverted = rgb.map((c) => Math.round((c * (1 - INVERT) + (1 - c) * INVERT) * 255) / 255);
  const [r, g, b] = HUE_180.map((row) => row[0] * inverted[0] + row[1] * inverted[1] + row[2] * inverted[2]);
  return `#${hex2(r)}${hex2(g)}${hex2(b)}${color.slice(7)}`.toLowerCase();
}

/** Whether the pane is dark: the person's pick wins, else it follows Herdr's appearance. @param {unknown} pick "dark", "light" or anything else for no pick @param {boolean} herdrDark */
export function chooseDark(pick, herdrDark) {
  if (pick === "dark") return true;
  return pick === "light" ? false : herdrDark;
}

/** Whether the shown Herdr theme is dark: its entry in themes() says, and a name that is not listed falls back to how bright its background is. @param {unknown} name settings().theme @param {{ name: string, light: boolean }[]} themes @param {string | undefined} background theme().background */
export function herdrDark(name, themes, background) {
  const listed = themes.find((t) => t.name === name);
  if (listed) return !listed.light;
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(background ?? "");
  if (!m) return false;
  return 0.2126 * parseInt(m[1], 16) + 0.7152 * parseInt(m[2], 16) + 0.0722 * parseInt(m[3], 16) < 128;
}

const LIGHT = {
  island: "#ffffff", hover: "#f1f0ff", picked: "#e0dfff", pickedInk: "#030064", ink: "#1b1b1f", keyInk: "#b8b8b8", divider: "#f1f0ff",
  button: "#f6f6f9", ring: "#4a47b1", outline: "#d6d6d6", checker: "#e3e3e3", checkerLight: "#ffffff", swatch: "#ffffff", sliderFill: "#ccccff", sliderThumb: "#3d3d3d",
  selection: "#6965db", handle: "#ffffff", point: "#ffffffe6", pointInk: "#5e5ad8", box: "#0000c80a", frameName: "#999999",
};

// Excalidraw's dark theme variables (css/theme.scss); the rest go through the dark filter as its interactive canvas does.
const DARK = {
  island: "#232329", hover: "#2e2d39", picked: "#403e6a", pickedInk: "#e0dfff", ink: "#e3e3e8", keyInk: "#8e8d9c", divider: "#2e2d39",
  button: "#18181b", ring: "#beb9ff", outline: "#4a4a4a", checker: "#3a3a3a", checkerLight: "#2a2a2a", swatch: "#2a2a2a", sliderFill: "#4e4b7a", sliderThumb: "#a8a5ff",
  selection: "#b4b0ff", handle: darkColor("#ffffff"), point: darkColor("#ffffffe6"), pointInk: darkColor("#5e5ad8"), box: darkColor("#0000c80a"), frameName: "#7a7a7a",
};

// Set once per render by the pane, so the drawing and the chrome read one answer.
let dark = false;

export const setDark = (on) => { dark = on; };

/** The chrome's colours in the current theme. */
export const ui = () => (dark ? DARK : LIGHT);

/** A colour of the file as it is drawn now. */
export const tint = (color) => (dark ? darkColor(color) : color);

/** Alt+Shift+D, Excalidraw's key for the theme. @param {import("gpui-kit").KeyEvent} e */
export const isThemeKey = (e) => e.key.toLowerCase() === "d" && e.modifiers.alt && e.modifiers.shift && !e.modifiers.control && !e.modifiers.platform;
