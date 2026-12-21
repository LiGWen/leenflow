import { useId, useMemo, useState } from "react";
import { MessageSquare, Search, X } from "lucide-react";
import type { AgentTask, Locale } from "../shared/types";
import { translate } from "./i18n";
import { workbenchText } from "./workbench-i18n";
import { findConversations } from "./conversation-search";
import { useModalDialog } from "./useModalDialog";
import "./workbench.css";

export default function QuickSwitch({
  tasks,
  locale,
  onOpen,
  onClose,
}: {
  tasks: AgentTask[];
  locale: Locale;
  onOpen: (task: AgentTask) => void;
  onClose: () => void;
}) {
  const dialog = useModalDialog();
  const id = useId();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const results = useMemo(
    () => findConversations(tasks, query).slice(0, 50),
    [tasks, query],
  );
  const current = Math.min(index, Math.max(0, results.length - 1));
  const w = (key: Parameters<typeof workbenchText>[1]) =>
    workbenchText(locale, key);
  const open = (task: AgentTask) => {
    onClose();
    onOpen(task);
  };
  return (
    <dialog
      ref={dialog}
      className="quick-switch"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-hint`}
      onCancel={onClose}
    >
      <header className="drawer-heading">
        <h2 id={`${id}-title`}>{w("quickOpen")}</h2>
        <button
          type="button"
          className="icon-button"
          aria-label={translate(locale, "close")}
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </header>
      <p id={`${id}-hint`}>{w("quickHint")}</p>
      <div className="quick-search-field">
        <Search size={18} />
        <input
          autoFocus
          type="search"
          role="combobox"
          aria-label={w("quickPlaceholder")}
          aria-expanded="true"
          aria-controls={`${id}-results`}
          aria-autocomplete="list"
          aria-activedescendant={
            results.length ? `${id}-${current}` : undefined
          }
          placeholder={w("quickPlaceholder")}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setIndex(0);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const next = results.length
                ? (current +
                    (event.key === "ArrowDown" ? 1 : -1) +
                    results.length) %
                  results.length
                : 0;
              setIndex(next);
              document
                .getElementById(`${id}-${next}`)
                ?.scrollIntoView({ block: "nearest" });
            } else if (event.key === "Enter") {
              event.preventDefault();
              if (results[current]) open(results[current]);
            }
          }}
        />
      </div>
      <div
        id={`${id}-results`}
        role="listbox"
        aria-label={w("quickOpen")}
        className="quick-results"
      >
        {results.map((task, n) => (
          <div
            key={task.id}
            id={`${id}-${n}`}
            role="option"
            aria-selected={n === current}
            className={n === current ? "selected" : ""}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => open(task)}
          >
            <MessageSquare size={17} />
            <div>
              <strong>{task.title}</strong>
              <small>{task.prompt.slice(0, 160)}</small>
            </div>
            <span className={`status ${task.status}`}>
              {translate(
                locale,
                task.status === "awaiting-approval" ? "awaiting" : task.status,
              )}
            </span>
          </div>
        ))}
      </div>
      {!results.length && <p role="status">{w("noResults")}</p>}
      <footer>{w("quickKeyboard")}</footer>
    </dialog>
  );
}
