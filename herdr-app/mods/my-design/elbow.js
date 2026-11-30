// The points an elbow arrow gets when a line or arrow is switched to one, ported from Excalidraw's convertLineToElbow. Pure: no herdr imports, so node can test it.

// Offsets and legs shorter than this, in scene units, are snapped away.
const SNAP = 20;

const isVert = (a, b) => a[0] === b[0];
const isHorz = (a, b) => a[1] === b[1];
const dist = (a, b) => (isVert(a, b) ? Math.abs(a[1] - b[1]) : Math.abs(a[0] - b[0]));

/** The line's points as right angles, with no straight-through points and no short jogs. Copies: the points given are never changed. @param {[number, number][]} points */
export function elbowPoints(points) {
  return collapseJogs(dropStraightThrough(orthogonal(points)));
}

/** The segments Excalidraw fixes on the new elbow arrow: every one but the first and last. @param {[number, number][]} points */
export function fixedSegmentsOf(points) {
  const segments = [];
  for (let i = 1; i < points.length - 2; i++) segments.push({ start: points[i], end: points[i + 1], index: i + 1 });
  return segments;
}

// Each step goes along an axis, with a bend where it would go diagonally; an offset under SNAP snaps onto the axis.
function orthogonal(points) {
  const src = points.filter((p, i) => i === 0 || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1]);
  const ortho = [[...points[0]]];
  for (let i = 1; i < src.length; i++) {
    const start = ortho[ortho.length - 1], end = [...src[i]];
    if (Math.abs(end[0] - start[0]) < SNAP) end[0] = start[0];
    else if (Math.abs(end[1] - start[1]) < SNAP) end[1] = start[1];
    if (!isVert(start, end) && !isHorz(start, end)) ortho.push([start[0], end[1]]);
    ortho.push(end);
  }
  return ortho;
}

function dropStraightThrough(ortho) {
  const kept = [ortho[0]];
  for (let i = 1; i < ortho.length - 1; i++) {
    const a = ortho[i - 1], b = ortho[i], c = ortho[i + 1];
    if (!((isVert(a, b) && isVert(b, c)) || (isHorz(a, b) && isHorz(b, c)))) kept.push(b);
  }
  kept.push(ortho[ortho.length - 1]);
  return kept;
}

function collapseJogs(trimmed) {
  const clean = [trimmed[0]];
  for (let i = 1; i < trimmed.length - 1; i++) {
    const a = clean[clean.length - 1], b = trimmed[i], c = trimmed[i + 1];
    if (isVert(a, b) !== isVert(b, c) && (dist(a, b) < SNAP || dist(b, c) < SNAP)) absorbJog(clean, a, b, c);
    else clean.push(b);
  }
  clean.push(trimmed[trimmed.length - 1]);
  return clean;
}

// Drops b, the corner of a short jog a-b-c: pulls c onto a-b's axis when b-c is the shorter leg, else slides a onto b-c's axis.
// The slide compares with a as it is moved, as Excalidraw's loop does, so it carries on only over points already on b's axis.
function absorbJog(clean, a, b, c) {
  if (dist(b, c) < dist(a, b)) {
    if (isVert(a, b)) c[0] = a[0];
    else c[1] = a[1];
    return;
  }
  const axis = isVert(b, c) ? 0 : 1;
  for (let k = clean.length - 1; k >= 0 && clean[k][axis] === a[axis]; k--) clean[k][axis] = b[axis];
}
