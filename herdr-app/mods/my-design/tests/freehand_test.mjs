import assert from "node:assert/strict";
import { freedrawOutline, freedrawSides } from "../freehand.js";
import { freedrawPieces } from "../ribbon.js";

const close = (got, want, message) => assert.ok(Math.abs(got[0] - want[0]) < 1e-9 && Math.abs(got[1] - want[1]) < 1e-9, `${message}: got ${got}, want ${want}`);
const stroke = (points, fields = {}) => ({ points, pressures: [], simulatePressure: true, strokeWidth: 2, ...fields });
const wave = [[0, 0], [10, 2], [20, 6], [30, 4], [40, 0], [50, -3]];

{
  // Expected points read from perfect-freehand 1.2's getStroke at Excalidraw's options (size 8.5, thinning 0.6, smoothing 0.5, streamline 0.5, sine easing, last).
  const outline = freedrawOutline(stroke(wave));
  assert.equal(outline.length, 52, "a stroke's outline has as many points as perfect-freehand gives it");
  close(outline[0], [1.050383245904196, -3.5012774863473206], "the outline starts where perfect-freehand's does");
  close(outline[7], [51.921100826340265, -5.193857108890164], "the end cap goes round as perfect-freehand's does");
  close(outline[51], [1.0507333684003282, -3.501172430516519], "the start cap closes the outline as perfect-freehand's does");
  const pressed = freedrawOutline(stroke(wave, { simulatePressure: false, pressures: [0.2, 0.4, 0.9, 0.9, 0.4, 0.2] }));
  close(pressed[5], [50.28316390335548, -7.085104066632849], "a stroke with recorded pressures uses them instead of simulating");
}
{
  const thin = freedrawOutline(stroke([[0, 0], [100, 0]], { strokeWidth: 1 }));
  const bold = freedrawOutline(stroke([[0, 0], [100, 0]], { strokeWidth: 4 }));
  const halfWidth = (outline) => Math.max(...outline.map((p) => Math.abs(p[1])));
  assert.ok(halfWidth(bold) > 3.5 * halfWidth(thin), "a wider strokeWidth draws a proportionally thicker stroke");
  const ends = freedrawOutline(stroke([[0, 0], [100, 0]]));
  assert.ok(Math.min(...ends.map((p) => p[0])) < 0 && Math.max(...ends.map((p) => p[0])) > 100, "round caps reach past both ends");
}
{
  const dot = freedrawSides(stroke([[0, 0], [0, 0]]));
  assert.equal(dot.left.length, 13, "a click-sized stroke is a round dot");
  assert.ok(dot.left.every(([x, y]) => Math.abs(Math.hypot(x, y) - Math.hypot(...dot.left[0])) < 1e-9), "every point of the dot is the same distance from its centre");
  assert.equal(freedrawSides(stroke([])), null, "a stroke with no points has no outline");
  assert.equal(freedrawSides(stroke(wave, { strokeWidth: 0 })), null, "a stroke with no width has no outline");
}
{
  const pieces = (points, width = 2) => freedrawPieces(stroke(points, { strokeWidth: width }));
  assert.equal(pieces(wave).length, 1, "a short stroke is painted as one piece");
  const long = Array.from({ length: 200 }, (_, i) => [i * 3, Math.sin(i / 10) * 20]);
  assert.ok(pieces(long).length > 1, "a long stroke is cut into pieces, so where it crosses itself the pieces overlap instead of cancelling");
  const veryLong = Array.from({ length: 3000 }, (_, i) => [i * 3, Math.sin(i / 10) * 20]);
  assert.ok(pieces(veryLong).length <= 25, "however long a stroke without sharp corners is, its pieces stay few");
  const reversal = [...Array.from({ length: 20 }, (_, i) => [i * 3, 0]), ...Array.from({ length: 20 }, (_, i) => [57 - i * 3, 2 + i * 0.5])];
  const corner = freedrawSides(stroke(reversal));
  assert.ok(corner.leftAt.some((at, i) => at === corner.leftAt[i + 1]), "a stroke that doubles back gets a corner fan");
  assert.ok(pieces(reversal).length >= 2, "a stroke that doubles back is split at the corner, so its two legs never share a piece");
  for (const piece of pieces(long)) for (const chain of piece) assert.ok(chain.length >= 2, "every chain has the two points its smoothing starts from");
}
{
  // GPUI fills even-odd: a point is painted when some piece, filled even-odd on its own, holds it.
  const evenOdd = (polygon, [x, y]) => polygon.reduce((inside, a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    return (a[1] > y) !== (b[1] > y) && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]) ? !inside : inside;
  }, false);
  const painted = (el, p) => freedrawPieces(el).some((piece) => evenOdd(piece.flat(), p));
  const figure8 = stroke(Array.from({ length: 160 }, (_, i) => [Math.sin((i / 159) * Math.PI * 2) * 50, Math.sin((i / 159) * Math.PI * 4) * 35]));
  assert.ok(!evenOdd(freedrawOutline(figure8), [0, 0]), "filled even-odd as one path, a figure 8 has a hole where it crosses itself");
  assert.ok(painted(figure8, [0, 0]), "painted in pieces, a figure 8 is solid where it crosses itself");
  const reversal = stroke([...Array.from({ length: 20 }, (_, i) => [i * 3, 0]), ...Array.from({ length: 20 }, (_, i) => [57 - i * 3, i * 0.8])]);
  assert.ok(!evenOdd(freedrawOutline(reversal), [57, 1]), "filled even-odd as one path, a stroke that doubles back has a hole at its turn");
  assert.ok(painted(reversal, [57, 1]), "painted in pieces, a stroke that doubles back is solid at its turn");
}
console.log("freehand ok");
