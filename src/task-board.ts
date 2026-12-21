import type { AgentTask, TaskStatus } from "../shared/types";
export const BOARD_LANES = ["ready", "attention", "running", "done"] as const;
export type BoardLane = (typeof BOARD_LANES)[number];
export type EndedFilter = "all" | "completed" | "failed" | "cancelled";
export function taskLane(status: TaskStatus): BoardLane {
  switch (status) {
    case "ready":
      return "ready";
    case "awaiting-approval":
      return "attention";
    case "running":
      return "running";
    default:
      return "done";
  }
}
export function projectBoard(
  tasks: readonly AgentTask[],
  query: string,
  ended: EndedFilter,
) {
  const lanes: Record<BoardLane, AgentTask[]> = {
    ready: [],
    attention: [],
    running: [],
    done: [],
  };
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  for (const task of tasks) {
    const lane = taskLane(task.status);
    if (lane === "done" && ended !== "all" && task.status !== ended) continue;
    const text = [
      task.title,
      task.prompt,
      ...task.steps.map((s) => `${s.providerName} ${s.model}`),
    ]
      .join(" ")
      .toLocaleLowerCase();
    if (words.every((word) => text.includes(word))) lanes[lane].push(task);
  }
  for (const lane of BOARD_LANES)
    lanes[lane].sort(
      (a, b) =>
        b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id),
    );
  return lanes;
}
