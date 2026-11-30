/** Whether a refresh starts a load now or waits for the running one. A load for another folder is never waited on: it may never settle, and its result is dropped anyway. @param {string | null} running the context the running load is for, null when none runs @param {string} context the context focused now @returns {"start" | "wait"} */
export function refreshAction(running, context) {
  return running === context ? "wait" : "start";
}
