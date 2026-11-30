// How much room a container gives its label and where the label sits, ported from Excalidraw's element/textElement.ts: a label wraps to the container's width less its padding, and a shape grows taller when its label needs it. Pure: no herdr imports, so node can test it.

import { textSize, FONT_SIZE } from "./build.js";
import { wrapText } from "./wrap.js";
import { placeLabel } from "./edit.js";

export const BOUND_TEXT_PADDING = 5;
const ARROW_LABEL_WIDTH_FRACTION = 0.7;
const ARROW_LABEL_MIN_WIDTH_PER_FONT_SIZE = 11;
const ALIGN_SHARE = { left: 0, center: 0.5, right: 1 };
const VERTICAL_SHARE = { top: 0, middle: 0.5, bottom: 1 };

/** How wide a label may grow before it wraps (getBoundTextMaxWidth). An arrow's is most of its width, at least 11 characters' height. */
export function labelMaxWidth(container, fontSize = FONT_SIZE) {
  const { width } = container;
  if (container.type === "arrow") return Math.max(ARROW_LABEL_WIDTH_FRACTION * width, fontSize * ARROW_LABEL_MIN_WIDTH_PER_FONT_SIZE);
  if (container.type === "ellipse") return Math.round((width / 2) * Math.SQRT2) - BOUND_TEXT_PADDING * 2;
  if (container.type === "diamond") return Math.round(width / 2) - BOUND_TEXT_PADDING * 2;
  return width - BOUND_TEXT_PADDING * 2;
}

/** How tall a shape's label may be before the shape grows (getBoundTextMaxHeight). */
export function labelMaxHeight(shape) {
  const { height } = shape;
  if (shape.type === "ellipse") return Math.round((height / 2) * Math.SQRT2) - BOUND_TEXT_PADDING * 2;
  if (shape.type === "diamond") return Math.round(height / 2) - BOUND_TEXT_PADDING * 2;
  return height - BOUND_TEXT_PADDING * 2;
}

/** The shape width or height that holds a label this wide or tall (computeContainerDimensionForBoundText). */
export function sizeForLabel(size, type) {
  const d = Math.ceil(size), padding = BOUND_TEXT_PADDING * 2;
  if (type === "ellipse") return Math.round(((d + padding) / Math.SQRT2) * 2);
  if (type === "diamond") return 2 * (d + padding);
  return d + padding;
}

/** The label placed by its alignment in the room its shape gives it (computeBoundTextPosition). */
function placeInShape(label, shape) {
  // The room starts the padding in from the box, and further in for the round and pointed shapes.
  const inset = shape.type === "ellipse" ? (1 - Math.SQRT2 / 2) / 2 : shape.type === "diamond" ? 1 / 4 : 0;
  const left = shape.x + BOUND_TEXT_PADDING + shape.width * inset, top = shape.y + BOUND_TEXT_PADDING + shape.height * inset;
  const roomWidth = labelMaxWidth(shape, label.fontSize), roomHeight = labelMaxHeight(shape);
  return {
    ...label,
    x: left + (roomWidth - label.width) * (ALIGN_SHARE[label.textAlign] ?? 0.5),
    y: top + (roomHeight - label.height) * (VERTICAL_SHARE[label.verticalAlign] ?? 0.5),
  };
}

/**
 * The label with its originalText wrapped to its container, sized and placed, and the container grown to hold it (redrawTextBoundingBox).
 * Only shapes grow; the container comes back unchanged, the same object, when the label fits.
 */
export function fitLabel(label, container) {
  const fontSize = label.fontSize ?? FONT_SIZE;
  const text = wrapText(label.originalText ?? label.text, fontSize, labelMaxWidth(container, fontSize));
  const sized = { ...label, text, ...textSize(text, fontSize, label.lineHeight) };
  if (container.type === "arrow") return { label: placeLabel(sized, container), container };
  let grown = container;
  if (sized.height > labelMaxHeight(grown)) grown = { ...grown, height: sizeForLabel(sized.height, grown.type) };
  if (sized.width > labelMaxWidth(grown, fontSize)) grown = { ...grown, width: sizeForLabel(sized.width, grown.type) };
  return { label: placeInShape(sized, grown), container: grown };
}

/** The label fitted to its container after a resize (handleBindTextResize): a box that has to grow to hold it grows upward while dragged by a top handle, so the handle stays under the pointer. */
export function fitLabelAfterResize(label, container, handle) {
  const fitted = fitLabel(label, container);
  const rise = handle.includes("n") ? fitted.container.height - container.height : 0;
  if (rise <= 0 || container.type === "arrow") return fitted;
  return { label: { ...fitted.label, y: fitted.label.y - rise }, container: { ...fitted.container, y: fitted.container.y - rise } };
}
