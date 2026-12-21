import type { AgentTask } from "../shared/types";

/** Search only the supplied scope. Output bodies are intentionally excluded. */
export function findConversations(
  tasks: readonly AgentTask[],
  query: string,
): AgentTask[] {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return tasks
    .filter((task) => {
      const searchable = [
        task.title,
        task.prompt,
        ...(task.turns ?? []).map((turn) => turn.prompt),
        ...task.steps.map((step) => `${step.providerName} ${step.model}`),
      ]
        .join("\n")
        .toLocaleLowerCase();
      return words.every((word) => searchable.includes(word));
    })
    .sort(
      (a, b) =>
        b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id),
    );
}
