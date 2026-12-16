// Which coordinator the Design button acts on, which file it draws and whether its pane is open. Pure, so node can test it.

const SAFE_NAME = /^[A-Za-z0-9._-]+$/;

export const EMPTY_SCENE = JSON.stringify(
  { type: "excalidraw", version: 2, source: "herdr my-design", elements: [], appState: { viewBackgroundColor: "#ffffff" }, files: {} },
  null,
  2,
);

const isCoordinator = (t) => t?.labels?.role === "coordinator";

const hasOwnDrawing = (t) => Boolean(t?.labels?.design) && !isCoordinator(t);

/** The coordinator a terminal stands for: itself when it is one, else the one in its `coord` label. */
function coordinatorOf(terminal, terminals) {
  if (isCoordinator(terminal)) return terminal;
  const coord = terminal?.labels?.coord;
  return coord ? terminals.find((t) => t.address === coord && isCoordinator(t)) ?? null : null;
}

/**
 * The terminal whose drawing the button acts on, or null: a child with its own `design` label, else its coordinator.
 * A focused mod pane (the drawing itself) has no terminal, so then the terminals shown in the focused tab decide,
 * a child with its own drawing first, then a coordinator, then any child's coordinator.
 */
export function designTarget(focused, terminals, panes) {
  if (!focused) return null;
  const by = (address) => terminals.find((t) => t.address === address);
  if (focused.terminal) {
    const own = by(focused.terminal);
    return hasOwnDrawing(own) ? own : coordinatorOf(own, terminals);
  }
  const shown = panes.filter((p) => p.tab === focused.tab && p.terminal).map((p) => by(p.terminal)).filter(Boolean);
  return shown.find(hasOwnDrawing) ?? shown.find(isCoordinator) ?? shown.map((t) => coordinatorOf(t, terminals)).find(Boolean) ?? null;
}

/** The drawing for a coordinator without a `design` label: designs/<session name, else address>.excalidraw in its space's knowledge dir. */
export function defaultDesignFile(home, target, sessionName) {
  const space = target.labels?.["herdr.space"];
  const name = SAFE_NAME.test(sessionName ?? "") && !/^\.+$/.test(sessionName) ? sessionName : target.address;
  if (!home || !SAFE_NAME.test(space ?? "") || /^\.+$/.test(space) || !SAFE_NAME.test(name)) return null;
  return `${home}/.claude/coordinator/spaces/${space}/designs/${name}.excalidraw`;
}

/** The session name for a Claude session id, from the texts of ~/.claude/sessions/*.json. */
export function sessionName(texts, sessionId) {
  for (const text of texts) {
    try {
      const entry = JSON.parse(text);
      if (sessionId && entry?.sessionId === sessionId) return entry.name ?? null;
    } catch {
      // A file caught half written is skipped.
    }
  }
  return null;
}

/**
 * The focused terminal's pane and the drawing pane in the focused tab, if any. A mod pane does not show its props,
 * so any my-design pane in the tab counts as its drawing.
 */
export function designPanes(focused, panes) {
  const own = focused?.terminal ? panes.find((p) => p.terminal === focused.terminal) ?? null : null;
  const drawing = focused ? panes.find((p) => p.tab === focused.tab && p.mod === "my-design") ?? null : null;
  return { own, drawing };
}
