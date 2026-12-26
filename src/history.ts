import type { AgentTask, Locale } from "../shared/types";
import { translate } from "./i18n";

import { byPin } from "../shared/retention";

// Deliberately opt-in and confined to the supplied scope. Never index tool audit records.
export function historyMatches(
  tasks: readonly AgentTask[],
  query: string,
  replies: boolean,
  pinnedOnly: boolean,
) {
  const needle = query.trim().toLowerCase();
  const matches: { task: AgentTask; preview: string; round?: number }[] = [];
  for (const task of tasks) {
    if (pinnedOnly && !task.pinned) continue;
    if (!needle || task.title.toLowerCase().includes(needle)) {
      matches.push({ task, preview: task.prompt.slice(0, 160) });
      continue;
    }
    const rounds = [...(task.turns ?? []), task];
    // Prefer the most recent matching turn and keep snippets short.
    search: for (let i = rounds.length - 1; i >= 0; i--) {
      const { prompt, steps } = rounds[i];
      for (const source of [
        prompt,
        ...steps.flatMap((step) => [
          step.providerName,
          step.model,
          ...(replies ? [step.output] : []),
        ]),
      ]) {
        if (!source) continue;
        const at = source.toLowerCase().indexOf(needle);
        if (at < 0) continue;
        const start = Math.max(0, at - 24);
        matches.push({
          task,
          round: i,
          preview:
            (start ? "…" : "") +
            source.slice(start, at + 136).replace(/\s+/g, " "),
        });
        break search;
      }
    }
  }
  return matches.sort((a, b) => byPin(a.task, b.task));
}

// Plain text avoids turning untrusted Markdown into live HTML on export.
export function transcript(task: AgentTask, locale: Locale) {
  const lines = [task.title, ""];
  [...(task.turns ?? []), task].forEach((turn, index) => {
    lines.push(
      `${translate(locale, "round")} ${index + 1} · ${translate(locale, turn.status === "awaiting-approval" ? "awaiting" : turn.status)}`,
      `${translate(locale, "you")}:`,
      turn.prompt,
      "",
    );
    for (const step of turn.steps) {
      if (step.output)
        lines.push(
          `${translate(locale, "assistant")} · ${step.providerName} / ${step.model}:`,
          step.output,
          "",
        );
    }
  });
  return {
    name: `LeenFlow-${task.createdAt.slice(0, 10)}.txt`,
    content: lines.join("\n"),
  };
}
