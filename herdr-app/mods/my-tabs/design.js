// Which coordinator the Design button acts on, which file it draws and whether its pane is open. Pure, so node can test it.

const SAFE_NAME = /^[A-Za-z0-9._-]+$/;

export const EMPTY_SCENE = JSON.stringify(
  { type: "excalidraw", version: 2, source: "herdr my-design", elements: [], appState: { viewBackgroundColor: "#ffffff" }, files: {} },
  null,
  2,
);

const isCoordinator = (t) => t?.labels?.role === "coordinator";

/** The coordinator a terminal stands for: itself when it is one, else the one in its `coord` label. */
function coordinatorOf(terminal, terminals) {
  if (isCoordinator(terminal)) return terminal;
  const coord = terminal?.labels?.coord;
  return coord ? terminals.find((t) => t.address === coord && isCoordinator(t)) ?? null : null;
}

/**
 * The coordinator for what is focused, or null. A focused mod pane (the drawing itself) has no terminal,
 * so then the terminals shown in the focused tab decide, a coordinator before a child.
 */
export function designTarget(focused, terminals, panes) {
  if (!focused) return null;
  const by = (address) => terminals.find((t) => t.address === address);
  if (focused.terminal) return coordinatorOf(by(focused.terminal), terminals);
  const shown = panes.filter((p) => p.tab === focused.tab && p.terminal).map((p) => by(p.terminal)).filter(Boolean);
  return shown.find(isCoordinator) ?? shown.map((t) => coordinatorOf(t, terminals)).find(Boolean) ?? null;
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
 * The coordinator's pane and the drawing pane in its tab, if any. A mod pane does not show its props,
 * so any my-design pane in the coordinator's tab counts as its drawing (one drawing per coordinator).
 */
export function designPanes(target, panes) {
  const own = target ? panes.find((p) => p.terminal === target.address) ?? null : null;
  const drawing = own ? panes.find((p) => p.tab === own.tab && p.mod === "my-design") ?? null : null;
  return { own, drawing };
}
