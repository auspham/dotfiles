// Tells the coordinator with this drawing open about a new comment: one line typed into its terminal, as SKILL.md "Design sessions" says it is pinged.

import { hc, terminals } from "herdr";
import { threadOf, pingLine, coordinatorFor } from "./threads.js";

/**
 * Sends the ping once the post is written; a post that did not save is not there to answer, so its text goes back in the reply box. With no coordinator, or when hc fails, the post stays and a notice says so.
 * @param {import("./main.js").default} pane @param {Promise<void>} written from doc.edit @param {{ id: string, post: import("./threads.js").Post }} sent the element and the post written on it
 */
export async function pingCoordinator(pane, written, sent, cx) {
  await written;
  const doc = pane.doc;
  const elements = doc.scene?.raw ?? [];
  const el = elements.find((e) => e.id === sent.id);
  const saved = threadOf(el)?.posts.some((p) => p.at === sent.post.at && p.text === sent.post.text);
  if (!saved) return keepTyped(pane, sent, cx);
  const to = coordinatorFor(terminals(), doc.path);
  if (!to) return doc.say("No coordinator has this drawing open", cx);
  const sentLine = await hc(["send", to, pingLine(elements, sent.id, sent.post.text, doc.path)]).catch((e) => ({ code: 1, stdout: "", stderr: String(e) }));
  if (sentLine.code !== 0) doc.say(`Could not tell the coordinator: ${sentLine.stderr.trim() || `hc exited ${sentLine.code}`}`, cx);
}

// Only into the same card's box, and only when nothing new was typed there meanwhile.
function keepTyped(pane, sent, cx) {
  if (pane.card?.id !== sent.id || pane.reply.value()) return;
  pane.reply.set_value(sent.post.text);
  cx.notify();
}
