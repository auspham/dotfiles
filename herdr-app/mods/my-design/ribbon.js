// Cuts a freedraw outline into short pieces painted as separate paths. Excalidraw fills its one outline nonzero, but GPUI fills a path even-odd, so where a stroke crosses itself one path would show a hole; separate pieces overlap without one. Pure: no herdr imports, so node can test it.

import { freedrawSides, SIZE_FACTOR } from "./freehand.js";

// A piece runs about this many stroke sizes along its side, so a loop small enough to cross itself inside one is mostly filled anyway. A long stroke gets longer pieces, so it has at most MAX_PIECES plus one per sharp corner.
const PIECE_SIZES = 3;
const MAX_PIECES = 24;

/**
 * The pieces of a freedraw outline. A piece is a list of chains joined by straight chords; a chain is drawn as Excalidraw smooths the outline, from the midpoint of its first two points through to the midpoint of its last two.
 * Each piece reaches one outline point past the chord where the next begins, so they overlap and no seam shows between them.
 * @returns {[number, number][][][]}
 */
export function freedrawPieces(el) {
  const s = freedrawSides(el);
  if (!s) return [];
  const step = Math.max(el.strokeWidth * SIZE_FACTOR * PIECE_SIZES, sideLength(s.left) / MAX_PIECES);
  return splitAtCorners(s).flatMap((run) => runPieces(run, step));
}

/**
 * The stroke split where it turns sharply. There perfect-freehand fans the left side half a turn round the point, the incoming stroke's round end, and fans the right side back, the outgoing stroke's round start; in one piece the two would overlap.
 * Each run ends at the last point of the left fan and the first point of the right fan, which meet, and the next run starts at those same points.
 * @param {import("./freehand.js").Sides} s @returns {import("./freehand.js").Sides[]}
 */
function splitAtCorners(s) {
  const runs = [];
  const run = (l0, l1, r0, r1) => ({ left: s.left.slice(l0, l1 + 1), leftAt: s.leftAt.slice(l0, l1 + 1), right: s.right.slice(r0, r1 + 1), rightAt: s.rightAt.slice(r0, r1 + 1), startCap: [], endCap: [] });
  let fromLeft = 0, fromRight = 0;
  for (let li = 1; li < s.leftAt.length; li++) {
    const at = s.leftAt[li];
    if (at !== s.leftAt[li - 1] || at === s.leftAt[li + 1]) continue;
    const ri = s.rightAt.indexOf(at);
    runs.push(run(fromLeft, li, fromRight, ri));
    fromLeft = li;
    fromRight = ri;
  }
  runs.push(run(fromLeft, s.left.length - 1, fromRight, s.right.length - 1));
  runs[0].startCap = s.startCap;
  // Excalidraw's end cap turns one and a half times. Filled nonzero, its first full turn is a disc the stroke's end already covers; filled even-odd it would punch a hole, so only the last half turn is kept.
  runs[runs.length - 1].endCap = s.endCap.slice(Math.ceil((s.endCap.length * 2) / 3));
  return runs;
}

/** One run's pieces, cut about `step` apart. @param {import("./freehand.js").Sides} s */
function runPieces(s, step) {
  const reversed = (points) => [...points].reverse();
  const cuts = cutPoints(s, step);
  if (cuts.length === 0) {
    const ring = [...s.left, ...s.endCap, ...reversed(s.right), ...s.startCap];
    return [[[ring[ring.length - 1], ...ring, ring[0]]]];
  }
  const first = cuts[0], last = cuts[cuts.length - 1];
  const pieces = [[[...reversed(s.right.slice(0, first.right + 2)), ...s.startCap, ...s.left.slice(0, first.left + 2)]]];
  for (let k = 0; k < cuts.length - 1; k++) {
    const from = cuts[k], to = cuts[k + 1];
    pieces.push([s.left.slice(from.left - 1, to.left + 2), reversed(s.right.slice(from.right - 1, to.right + 2))]);
  }
  pieces.push([[...s.left.slice(last.left - 1), ...s.endCap, ...reversed(s.right.slice(last.right - 1))]]);
  return pieces;
}

const sideLength = (side) => side.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - side[i - 1][0], p[1] - side[i - 1][1]) : 0), 0);

/**
 * Where the pieces of a run meet: positions on the left and right sides that came from the same stroke point, outside any corner fan, about `step` apart along the left side.
 * Every piece keeps at least three points on each side, so the overlaps never run past the next cut.
 * @param {import("./freehand.js").Sides} s
 */
function cutPoints(s, step) {
  const at = s.leftAt, cuts = [];
  let run = 0, prev = { left: 0, right: 0 };
  for (let li = 1; li < s.left.length - 3; li++) {
    run += Math.hypot(s.left[li][0] - s.left[li - 1][0], s.left[li][1] - s.left[li - 1][1]);
    if (run < step || li - prev.left < 3 || at[li - 1] === at[li] || at[li + 1] === at[li]) continue;
    const ri = s.rightAt.indexOf(at[li]);
    if (ri - prev.right < 3 || ri >= s.right.length - 3) continue;
    prev = { left: li, right: ri };
    cuts.push(prev);
    run = 0;
  }
  return cuts;
}
