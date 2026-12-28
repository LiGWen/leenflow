import { useEffect, useState } from "react";
import type { AppState, ExecutionMode } from "../shared/types";

type Draft = {
  workspace: string;
  project: string;
  selected: string;
  text: string;
  mode: ExecutionMode;
  localOnly: boolean;
  preferred: string;
};

// A new chat in All projects is created as unassigned. Keep those two views in sync.
export function useDrafts(
  state: AppState,
  workspace: string,
  project: string,
  selected: string,
) {
  const [entries, update] = useState(new Map<string, Draft>());
  const task = state.tasks.find((item) => item.id === selected);
  const scope = {
    workspace,
    project: project === "*" ? "" : project,
    selected,
  };
  const key = JSON.stringify(scope);
  const current = entries.get(key) ?? {
    ...scope,
    text: "",
    mode: task?.mode ?? state.settings.executionMode,
    localOnly: Boolean(task?.localOnly || state.settings.localOnly),
    preferred: state.settings.preferredProviderId,
  };
  function patch(
    changes: Partial<Pick<Draft, "mode" | "text" | "localOnly" | "preferred">>,
  ) {
    update((prev) =>
      new Map(prev).set(key, { ...(prev.get(key) ?? current), ...changes }),
    );
  }
  function clear(sentTo?: string) {
    update((prev) => {
      const next = new Map(prev);
      next.delete(key);
      const destination = sentTo ? { ...scope, selected: sentTo } : scope;
      next.set(JSON.stringify(destination), {
        ...current,
        ...destination,
        text: "",
      });
      return next;
    });
  }
  const { tasks, workspaces, projects } = state;
  useEffect(() => {
    update((prev) => {
      if (!prev.size) return prev;
      const valid = [...prev].filter(
        ([, entry]) =>
          workspaces.some((w) => w.id === entry.workspace) &&
          (!entry.project ||
            projects.some(
              (p) =>
                p.id === entry.project && p.workspaceId === entry.workspace,
            )) &&
          (!entry.selected || tasks.some((t) => t.id === entry.selected)),
      );
      return valid.length === prev.size ? prev : new Map(valid);
    });
  }, [tasks, workspaces, projects]);
  // Tightening a global setting also protects drafts left open in another project.
  useEffect(() => {
    if (!state.settings.localOnly && state.settings.executionMode !== "confirm")
      return;
    update(
      (prev) =>
        new Map(
          [...prev].map(([key, item]) => [
            key,
            {
              ...item,
              localOnly: item.localOnly || state.settings.localOnly,
              mode:
                state.settings.executionMode === "confirm"
                  ? "confirm"
                  : item.mode,
            },
          ]),
        ),
    );
  }, [state.settings.localOnly, state.settings.executionMode]);
  // Never attach imported text to an unrelated conversation or replace an unsent draft.
  function stageNew(text: string) {
    const dest = { ...scope, selected: '' };
    const target = JSON.stringify(dest);
    if (entries.get(target)?.text.trim()) return false;
    const entry: Draft = { ...dest, text, mode: 'confirm', localOnly: state.settings.localOnly || current.localOnly || !!entries.get(target)?.localOnly, preferred: '' };
    update(prev => new Map(prev).set(target, entry));
    return true;
  }
  return { current, patch, clear, key, stageNew, hasDrafts: [...entries.values()].some(d => d.text.trim()) };
}
