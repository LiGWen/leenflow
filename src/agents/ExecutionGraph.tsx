import { useState } from "react";
import type { AgentTask, Locale } from "../../shared/types";
import { reported, charge } from "../../shared/usage";
import { txt } from "./text";
import "./execution.css";
function layout(task: AgentTask) {
  const columns: number[][] = [];
  const nodes: { depth: number; parents: number[]; x: number; y: number }[] =
    [];
  task.steps.forEach((step, i) => {
    const parents = (step.depends ?? [])
      .map((id) => task.steps.findIndex((s) => s.id === id))
      .filter((n) => n >= 0 && n < i);
    const review=task.steps.findIndex(s=>s.review);
    const checkpoint = task.steps.findIndex(s => s.checkpoint);
    if (checkpoint >= 0 && i > checkpoint && (review < 0 || i <= review)) parents.push(checkpoint);
    if(review>=0 && i>review)parents.push(review);
    if (i && !parents.length) parents.push(0);
    const depth = i ? 1 + Math.max(...parents.map((j) => nodes[j].depth)) : 0;
    (columns[depth] ??= []).push(i);
    nodes.push({ parents, depth, x: depth * 215 + 6, y: 0 });
  });
  const height = Math.max(...columns.map((c) => c.length)) * 108 + 6;
  columns.forEach((c) =>
    c.forEach((i, j) => {
      nodes[i].y = Math.round(((height - 6) * (j + 0.5)) / c.length) - 46;
    }),
  );
  return { nodes, height, width: columns.length * 215 };
}
export function ExecutionGraph({
  task,
  locale,
  status,
  onOpen,
  onError,
}: {
  task: AgentTask;
  locale: Locale;
  status: (s: string) => string;
  onOpen: (t: AgentTask) => void;
  onError: (e: unknown) => void;
}) {
  const [id, pick] = useState("");
  const [feedback, edit] = useState("");
  const [busy, lock] = useState(false);
  const a = (k: Parameters<typeof txt>[1]) => txt(locale, k);
  const { nodes, height, width } = layout(task);
  const done = task.steps.filter((s) => s.status === "completed").length;
  const selected =
    task.steps.find((s) => s.id === id) ??
    task.steps.find((s) =>
      ["running", "failed", "awaiting-approval"].includes(s.status),
    ) ??
    task.steps.at(-1)!;
  const finished = ["completed", "failed", "cancelled"].includes(task.status);
  const meters = selected.requests ?? [];
  async function recover(from: string) {
    const api = window.leenflow;
    if (!api || busy) return;
    lock(true);
    try {
      const next = await api.recoverTeam(task.id, from, from ? "" : feedback);
      await api.startTask(next.id);
      onOpen(next);
    } catch (e) {
      onError(e);
    } finally {
      lock(false);
    }
  }
  return (
    <section className="team-graph" aria-label={a("graph")}>
      <header>
        <strong>
          {a("graph")} · {done}/{nodes.length}
        </strong>
        <progress max={nodes.length} value={done} aria-label={a("graph")} />
        <small>
          {status(task.status)}{" "}
          {task.originId && `↶ ${task.originId.slice(0, 8)}`}
        </small>
      </header>
      <div className="team-scroll" tabIndex={0}>
        <div style={{ position: "relative", width, height }}>
          <svg width={width} height={height} aria-hidden="true">
            {nodes.map((to, i) =>
              to.parents.map((j) => {
                const from = nodes[j];
                const x = from.x + 180,
                  y = from.y + 46;
                return (
                  <path
                    key={`${i}-${j}`}
                    fill="none"
                    stroke={
                      task.steps[i] === selected
                        ? "var(--accent)"
                        : "currentColor"
                    }
                    strokeWidth="1.6"
                    opacity={task.steps[i] === selected ? 1 : 0.45}
                    d={`M ${x} ${y} C ${x + 18} ${y} ${to.x - 18} ${to.y + 46} ${to.x} ${to.y + 46} m -6 -4 l 6 4 -6 4`}
                  />
                );
              }),
            )}
          </svg>
          {nodes.map(({ x, y, parents }, i) => {
            const s = task.steps[i];
            return (
              <button
                key={s.id}
                data-node={i}
                data-state={s.status}
                style={{ left: x, top: y }}
                aria-pressed={selected === s}
                onClick={() => pick(s.id)}
              >
                <strong>
                  {i + 1} · {s.title}
                </strong>
                <span>
                  {s.agent} · {s.model}
                </span>
                <small>
                  {s.reused ? a("reused") : status(s.status)}{" "}
                  {parents.length > 0 &&
                    `← ${parents.map((n) => n + 1).join(",")}`}
                </small>
              </button>
            );
          })}
        </div>
      </div>
      <div className="node-info">
        <strong>
          {selected.title} · {selected.agent}
        </strong>
        <p>
          {selected.providerName} · {selected.model} ·{" "}
          {selected.connectionFingerprint?.split("|").slice(1).join("|")}
        </p>
        <small>{selected.reason}</small>
        {meters.map((m, i) => {
          const cost = charge(m.invoice) ?? reported(m);
          return (
            <p key={i}>
              {m.durationMs ?? "—"} ms · ↓ {m.input ?? "—"} ↑ {m.output ?? "—"}{" "}
              · {cost ? `${cost.currency} ${cost.amount}` : "—"}
            </p>
          );
        })}
        {selected.error && <p role="alert">{selected.error}</p>}
        <details>
          <summary>
            {a("review")} · {selected.output.length}
          </summary>
          <pre>
            {selected.instruction}
            {"\n\n"}
            {selected.output}
          </pre>
        </details>
        {finished && (
          <>
            <p>{a("branch")}</p>
            <div className="flow-actions">
              {selected.kind !== "plan" && (
                <button
                  data-replay
                  disabled={busy || !!feedback}
                  onClick={() => void recover(selected.id)}
                >
                  {a("replay")}
                </button>
              )}
              <input
                maxLength={1200}
                value={feedback}
                onChange={(e) => edit(e.target.value)}
                placeholder={a("replan")}
                aria-label={a("replan")}
              />
              <button
                data-replan
                disabled={busy}
                onClick={() => void recover("")}
              >
                {a("replan")}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
