// Dragging one point of the selected arrow or line, as Excalidraw's LinearElementEditor does: the point follows the pointer, and an arrow's end let go over a box, diamond or ellipse binds to it,
// cut back to its outline as a drawn arrow's end is; let go anywhere else it lets go of the shape it was on. Lines bind to nothing. Pure: no herdr imports, so node can test it.

import { shapeAt, edgePoint, binding, withPoints } from "./arrows.js";
import { boundText } from "./edit.js";
import { fitLabel } from "./label.js";

/** A press on a point handle being dragged: which point, and the press's offset from it. @typedef {import("./edit.js").Drag & { index: number, offset: { x: number, y: number } }} PointDrag */

/** The changes from dragging a point: the arrow or line with its label refitted, and for an arrow's end the shapes it lets go of or binds to. @param {PointDrag} drag */
export function pointChanges(elements, drag) {
  const el = elements.find((e) => e.id === drag.ids[0]);
  if (!el) return [];
  const pts = el.points.map(([x, y]) => [el.x + x, el.y + y]);
  pts[drag.index] = [drag.at.x - drag.offset.x, drag.at.y - drag.offset.y];
  const end = drag.index === 0 ? "start" : drag.index === pts.length - 1 ? "end" : null;
  if (el.type !== "arrow" || !end) return withLabel(elements, withPoints(el, pts));
  return rebindEnd(elements, el, pts, end);
}

// An arrow's label wraps again to the room its new length gives it, and is placed on it.
function withLabel(elements, moved) {
  const label = boundText(elements, moved);
  return label ? [moved, fitLabel(label, moved).label] : [moved];
}

const listed = (shape, id) => (shape.boundElements ?? []).some((b) => b.id === id);

// The arrow with this end bound to the shape under it, or to nothing, and each shape's boundElements to match.
function rebindEnd(elements, arrow, pts, end) {
  const i = end === "start" ? 0 : pts.length - 1, next = pts[end === "start" ? 1 : pts.length - 2];
  const key = `${end}Binding`, other = arrow[end === "start" ? "endBinding" : "startBinding"]?.elementId ?? null;
  let shape = shapeAt(elements, { x: pts[i][0], y: pts[i][1] });
  // A two-point arrow never has both ends on one shape (isLinearElementSimpleAndAlreadyBound).
  if (shape && pts.length < 3 && shape.id === other) shape = null;
  if (shape) {
    const cut = edgePoint(shape, { x: next[0], y: next[1] });
    pts[i] = [cut.x, cut.y];
  }
  const moved = { ...withPoints(arrow, pts), [key]: binding(shape, { x: pts[i][0], y: pts[i][1] }) };
  const changes = withLabel(elements, moved);
  const left = elements.find((el) => el.id === arrow[key]?.elementId);
  // The shape let go of keeps listing the arrow while its other end is still on it.
  if (left && left.id !== shape?.id && left.id !== other) changes.push({ ...left, boundElements: (left.boundElements ?? []).filter((b) => b.id !== arrow.id) });
  if (shape && !listed(shape, arrow.id)) changes.push({ ...shape, boundElements: [...(shape.boundElements ?? []), { id: arrow.id, type: "arrow" }] });
  return changes;
}
