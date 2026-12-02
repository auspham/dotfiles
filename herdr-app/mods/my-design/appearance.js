// Which theme the pane is in: the person's pick once made, else Herdr's own appearance. The pick is shared and persisted, so it survives a restart.

import { settings, themes, theme, shared, setShared } from "herdr";
import { chooseDark, herdrDark } from "./theme.js";

const PICK = "my-design.theme";

export const isDark = () => chooseDark(shared(PICK), herdrDark(settings()?.theme, themes(), theme().background));

/** Switches to the other theme and keeps the choice. */
export const toggleTheme = () => { setShared(PICK, isDark() ? "light" : "dark"); };
