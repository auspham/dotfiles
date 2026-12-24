// The pane's theme and grid, the same for every drawing. The theme is the person's pick once made, else Herdr's own appearance; the grid is off until turned on. Picks are shared and persisted, so they survive a restart.

import { settings, themes, theme, shared, setShared } from "herdr";
import { chooseDark, herdrDark } from "./theme.js";
import { chooseGrid } from "./grid.js";

const PICK = "my-design.theme";
const GRID = "my-design.grid";

export const isDark = () => chooseDark(shared(PICK), herdrDark(settings()?.theme, themes(), theme().background));

/** Switches to the other theme and keeps the choice. */
export const toggleTheme = () => { setShared(PICK, isDark() ? "light" : "dark"); };

export const isGridOn = () => chooseGrid(shared(GRID));

export const toggleGrid = () => { setShared(GRID, !isGridOn()); };
