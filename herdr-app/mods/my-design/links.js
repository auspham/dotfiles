// Code links on an element: customData.code, a list of "<absolute path>" or "<absolute path>:<line>" that "Open in Zed" opens. Pure: no herdr imports, so node and hdesign can use it.

const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

/** True for an absolute path with an optional :line, the form Zed opens. */
export const isLink = (v) => typeof v === "string" && /^\/[^\0:]+(:[1-9]\d*)?$/.test(v);

/** An element's links, those of customData.code that are well formed. @returns {string[]} */
export function linksOf(el) {
  const code = isObject(el?.customData) ? el.customData.code : null;
  return Array.isArray(code) ? code.filter(isLink) : [];
}

/** The links of all these elements, each once, in order. */
export const linksOfAll = (elements) => [...new Set(elements.flatMap(linksOf))];

/** The element with its links replaced, its other customData (the thread) kept. @param {string[]} links */
export function withLinks(el, links) {
  return { ...el, customData: { ...(isObject(el.customData) ? el.customData : {}), code: links } };
}
