// Excalidraw's grid: which lines a view shows and how the file spells their spacing. Lines only, no snapping. Pure: no herdr imports, so node can test it.

/** @typedef {{ size: number, step: number }} Grid */
/** @typedef {{ xs: number[], ys: number[], width: number }} LineSet pane px positions and the stroke width in px */

// Excalidraw's DEFAULT_GRID_SIZE and DEFAULT_GRID_STEP.
const DEFAULT_SIZE = 20;
const DEFAULT_STEP = 5;
// Below this many px between lines Excalidraw draws only the strong ones.
const MIN_MINOR_GAP = 10;

const positive = (v, fallback) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : fallback);

/** The grid's spacing from a file's appState. @param {Record<string, unknown>} appState @returns {Grid} */
export const parseGrid = (appState) => ({
  size: positive(appState.gridSize, DEFAULT_SIZE),
  step: positive(appState.gridStep, DEFAULT_STEP),
});

/** Whether the grid shows: only once the person has turned it on. @param {unknown} pick */
export const chooseGrid = (pick) => pick === true;

/** Cmd+' on a Mac, Ctrl+' elsewhere, Excalidraw's key for the grid. @param {import("gpui-kit").KeyEvent} e @param {boolean} mac */
export function isGridKey(e, mac) {
  const { control, platform, alt, shift } = e.modifiers;
  return e.key === "'" && (mac ? platform && !control : control && !platform) && !alt && !shift;
}

// A line a whole px wide sits on the half px so it stays crisp; a thinner one keeps its place and its faintness, as strokeGrid's snap does at 1x.
const snap = (position, width) => (width < 1 ? position : Math.round(position - 0.5) + 0.5);

// The scene multiples of the grid size inside [0, length) px of the pane, as pane px, split into strong and minor.
function across(offset, length, grid, zoom) {
  const cell = grid.size;
  const first = Math.floor(-offset / zoom / cell), last = Math.ceil((length - offset) / zoom / cell);
  const strong = [], minor = [];
  for (let k = first; k <= last; k++) {
    const isStrong = grid.step > 1 && k % grid.step === 0;
    if (!isStrong && cell * zoom < MIN_MINOR_GAP) continue;
    (isStrong ? strong : minor).push(k * cell * zoom + offset);
  }
  return { strong, minor };
}

/**
 * The lines the grid shows over a pane: one in every `size` scene px, every `step`-th strong, and the minor ones left out once they are under 10 px apart. Widths are Excalidraw's: 1 px, or less when zoomed out far.
 * @param {import("./view.js").View} view @param {{ width: number, height: number }} size @param {Grid} grid @returns {{ strong: LineSet, minor: LineSet }}
 */
export function gridLines(view, size, grid) {
  const x = across(view.x, size.width, grid, view.zoom), y = across(view.y, size.height, grid, view.zoom);
  const set = (kind, widthAtZoom) => {
    const width = Math.min(1, widthAtZoom);
    return { xs: x[kind].map((p) => snap(p, width)), ys: y[kind].map((p) => snap(p, width)), width };
  };
  return { strong: set("strong", 4 * view.zoom), minor: set("minor", view.zoom) };
}
