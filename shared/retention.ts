import type { AgentTask } from "./types";

const recent = (a: AgentTask, b: AgentTask) =>
  b.updatedAt.localeCompare(a.updatedAt);
export const byPin = (a: AgentTask, b: AgentTask) =>
  Number(!!b.pinned) - Number(!!a.pinned) || recent(a, b);

/** Shared by the renderer and store so an evicted conversation cannot linger in the UI. */
export function retainTasks(tasks: readonly AgentTask[], reopening = false) {
  const active: AgentTask[] = [];
  const finished: AgentTask[] = [];
  for (const task of tasks) {
    if (
      !reopening &&
      ["ready", "running", "awaiting-approval"].includes(task.status)
    )
      active.push(task);
    else finished.push(task);
  }
  if (finished.length > 100) finished.sort(byPin);
  return [...active, ...finished.slice(0, 100)].sort(recent);
}
