// How to bring an agent's pane into view. Pure: no herdr imports, so node can test it.

/** @typedef {{ pane: string, tab: string, zoomed?: boolean }} PaneRow */
/** @typedef {{ id: string, tabs: { id: string }[] }} SpaceRow */
/** @typedef {[string, Record<string, string>]} Command */

/** The commands that show an agent's pane. Herdr moves a tab's zoom to whichever pane takes focus, so when another pane of its tab is zoomed (the design drawing), only the space and tab are selected and that pane stays zoomed. @param {string | undefined} pane @param {PaneRow[]} panes @param {SpaceRow[]} spaces @returns {Command[]} */
export function showAgent(pane, panes, spaces) {
  const row = panes.find((p) => p.pane === pane);
  const space = spaces.find((s) => s.tabs.some((t) => t.id === row?.tab));
  const otherZoomed = row && panes.some((p) => p.tab === row.tab && p.zoomed && p.pane !== pane);
  if (!otherZoomed || !space) return [["pane.focus", { pane: String(pane) }]];
  return [["space.select", { id: space.id }], ["tab.select", { id: row.tab }]];
}
