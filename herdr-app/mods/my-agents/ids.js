// The short id shown before an agent's name. Pure: no herdr imports, so node can test it.

/** The terminal part of an agent address: `t71` for `t71` and for `vps/t71`. @param {string} address @returns {string} */
export function shortId(address) {
  return address.split("/").pop() ?? address;
}
