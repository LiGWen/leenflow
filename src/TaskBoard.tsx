import { useId, useMemo, useState } from "react";
import { Plus, Search, Square } from "lucide-react";
import type { AgentTask, Locale, Provider } from "../shared/types";
import { translate } from "./i18n";
import { workbenchText } from "./workbench-i18n";
import { boardText } from "./board-i18n";
import { BOARD_LANES, projectBoard, type EndedFilter } from "./task-board";
import "./task-board.css";

export default function TaskBoard({
  tasks,
  locale,
  onOpen,
  onCancel,
  onNew,
}: {
  tasks: AgentTask[];
  providers: Provider[];
  locale: Locale;
  onOpen: (task: AgentTask) => void;
  onCancel: (task: AgentTask) => void;
  onNew: () => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [ended, setEnded] = useState<EndedFilter>("all");
  const lanes = useMemo(
    () => projectBoard(tasks, query, ended),
    [tasks, query, ended],
  );
  const b = (key: Parameters<typeof boardText>[1]) => boardText(locale, key);
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);
  const date = new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <div className="page-content task-board-page">
      <div className="page-title">
        <div>
          <h1>{workbenchText(locale, "board")}</h1>
          <p>{b("hint")}</p>
        </div>
        <button className="primary" onClick={onNew}>
          <Plus size={17} />
          {t("newChat")}
        </button>
      </div>
      <div className="board-toolbar">
        <div className="search-field">
          <Search size={17} />
          <input
            aria-label={b("search")}
            placeholder={b("search")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <select
          aria-label={b("endedFilter")}
          value={ended}
          onChange={(event) => setEnded(event.target.value as EndedFilter)}
        >
          <option value="all">{b("all")}</option>
          {(["completed", "failed", "cancelled"] as const).map((status) => (
            <option key={status} value={status}>
              {t(status)}
            </option>
          ))}
        </select>
      </div>
      <div className="board-grid">
        {BOARD_LANES.map((lane) => (
          <section
            key={lane}
            className={`board-lane board-${lane}`}
            aria-labelledby={`${id}-${lane}`}
          >
            <header>
              <h2 id={`${id}-${lane}`}>{b(lane)}</h2>
              <span>{lanes[lane].length}</span>
            </header>
            {!lanes[lane].length && <p className="board-empty">{b("empty")}</p>}
            {lanes[lane].map((task) => {
              const current =
                task.steps.find((step) =>
                  ["running", "awaiting-approval", "pending"].includes(
                    step.status,
                  ),
                ) ?? task.steps.at(-1);
              const completed = task.steps.filter(
                (step) => step.status === "completed",
              ).length;
              return (
                <article className="task-board-card" key={task.id}>
                  <button
                    className="board-open"
                    onClick={() => onOpen(task)}
                    aria-label={task.title}
                  >
                    <span className={`status ${task.status}`}>
                      {t(
                        task.status === "awaiting-approval"
                          ? "awaiting"
                          : task.status,
                      )}
                    </span>
                    <h3>{task.title}</h3>
                    <p>{task.prompt.slice(0, 240)}</p>
                    <small>
                      {current
                        ? `${current.providerName} · ${current.model}`
                        : t("noOutput")}
                    </small>
                    <span className="board-progress">
                      {b("progress")} {completed}/{task.steps.length}
                    </span>
                    <time dateTime={task.updatedAt}>
                      {date.format(new Date(task.updatedAt))}
                    </time>
                  </button>
                  {lane !== "done" && (
                    <button
                      className="board-cancel"
                      onClick={() => onCancel(task)}
                      aria-label={`${b("cancel")} ${task.title}`}
                    >
                      <Square size={12} />
                      {b("cancel")}
                    </button>
                  )}
                </article>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  );
}
