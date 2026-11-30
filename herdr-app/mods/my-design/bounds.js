// Scene-space boxes of elements and of a whole scene. Pure: no herdr imports, so node can test it.

/** @typedef {{ x: number, y: number, width: number, height: number }} Box */

/** The element's axis-aligned box in scene units. Arrows, lines and freedraw take theirs from their points, not width and height. @param {import("./scene.js").Element} el @returns {Box} */
export function elementBounds(el) {
  if (!el.points) return { x: el.x, y: el.y, width: el.width, height: el.height };
  if (el.points.length === 0) return { x: el.x, y: el.y, width: 0, height: 0 };
  const xs = el.points.map((p) => p[0]), ys = el.points.map((p) => p[1]);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  return { x: el.x + minX, y: el.y + minY, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY };
}

/** The box around every element, or null for an empty scene. @param {import("./scene.js").Element[]} elements @returns {Box | null} */
export function sceneBounds(elements) {
  if (elements.length === 0) return null;
  const boxes = elements.map(elementBounds);
  const minX = Math.min(...boxes.map((b) => b.x)), minY = Math.min(...boxes.map((b) => b.y));
  const maxX = Math.max(...boxes.map((b) => b.x + b.width)), maxY = Math.max(...boxes.map((b) => b.y + b.height));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
