import { useState } from "react";
import {
  BookOpen,
  CirclePlus,
  FilePlus2,
  Pencil,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type {
  LeenFlowAPI,
  Locale,
  PromptTemplate,
  TemplateInput,
  Workspace,
} from "../shared/types";
import { appendPrompt, expand, fields, promptLimit } from "../shared/templates";
import { translate } from "./i18n";
import { libraryText } from "./library-i18n";
import { workbenchText } from "./workbench-i18n";
import { useModalDialog } from "./useModalDialog";

export default function TemplateLibrary({
  api,
  workspace,
  templates,
  draft,
  locale,
  onClose,
  onInsert,
  onChanged,
  initialSelection,
}: {
  initialSelection: string;
  api: LeenFlowAPI;
  workspace: Workspace;
  templates: PromptTemplate[];
  draft: string;
  locale: Locale;
  onClose: () => void;
  onInsert: (text: string) => void;
  onChanged: () => Promise<void>;
}) {
  const dialog = useModalDialog();
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);
  const l = (key: Parameters<typeof libraryText>[1]) =>
    libraryText(locale, key);
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState(initialSelection);
  const [editing, setEditing] = useState<TemplateInput | null>(null);
  const [values, setValues] = useState(new Map<string, string>());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const local = templates.filter((item) => item.workspaceId === workspace.id);
  const examples = [
    ...(["notes", "review", "translate"] as const).map((id) => ({
      id,
      name: l(id),
      body: l(`${id}Body`),
    })),
    ...(["writing", "coding", "analysis"] as const).map((id) => ({
      id,
      name: t(id),
      body: t(`${id}Prompt`),
    })),
  ];
  const groups = [
    { title: workspace.name, items: local },
    { title: l("builtIn"), items: examples },
  ].map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      `${item.name}\n${item.body}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    ),
  }));
  const choices = groups.flatMap((g) => g.items);
  const current = choices.find((item) => item.id === selection) ?? choices[0];
  const saved = local.find((item) => item.id === current?.id);
  const fieldsToFill = fields(current?.body ?? "");
  const preview = expand(current?.body ?? "", values);
  const overflow =
    preview.overflow || appendPrompt(draft, preview.text) === null;
  function select(id: string) {
    setSelection(id);
    setValues(new Map());
    setError("");
  }
  function edit(item?: TemplateInput) {
    setError("");
    setEditing(item ?? null);
  }
  async function commit(action: () => Promise<string>) {
    setBusy(true);
    setError("");
    try {
      const id = await action();
      await onChanged();
      setQuery("");
      select(id);
      setEditing(null);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message.replace(
              /^Error invoking remote method '[^']+': (?:Error: )?/,
              "",
            )
          : t("error"),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="template-library"
      aria-labelledby="template-title"
      onCancel={onClose}
    >
      <header className="drawer-heading">
        <div>
          <h2 id="template-title">
            <BookOpen size={19} />
            {l("library")}
          </h2>
          <small>{workspace.name}</small>
        </div>
        <button
          className="icon-button"
          aria-label={t("close")}
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </header>
      {error && (
        <div role="alert" className="inline-error">
          {error}
        </div>
      )}
      {editing ? (
        <form
          className="template-editor"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy)
              void commit(async () => (await api.saveTemplate(editing)).id);
          }}
        >
          <label>
            {t("name")}
            <input
              autoFocus
              maxLength={80}
              required
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            />
          </label>
          <label>
            {t("prompt")}
            <textarea
              maxLength={promptLimit}
              required
              rows={9}
              value={editing.body}
              onChange={(e) => setEditing({ ...editing, body: e.target.value })}
            />
          </label>
          <small>
            {l("variable")} · {fields(editing.body).length}/12
          </small>
          <p>{l("privacy")}</p>
          <footer>
            <button type="button" disabled={busy} onClick={() => edit()}>
              {t("cancel")}
            </button>
            <button
              className="primary"
              disabled={
                busy ||
                !editing.name.trim() ||
                !editing.body.trim() ||
                fields(editing.body).length > 12
              }
            >
              {t("save")}
            </button>
          </footer>
        </form>
      ) : (
        <div className="template-columns">
          <div className="template-catalog">
            <label className="quick-search-field">
              <Search size={16} />
              <input
                type="search"
                autoFocus
                aria-label={l("search")}
                placeholder={l("search")}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  select("");
                }}
              />
            </label>
            <div className="template-list">
              {groups.map(
                ({ title, items }, i) =>
                  items.length > 0 && (
                    <section key={i}>
                      <h3>{title}</h3>
                      {items.map((item) => (
                        <button
                          key={item.id}
                          aria-pressed={item.id === current?.id}
                          onClick={() => select(item.id)}
                        >
                          {item.name}
                        </button>
                      ))}
                    </section>
                  ),
              )}
            </div>
            <footer>
              <button
                disabled={busy}
                onClick={() =>
                  edit({ workspaceId: workspace.id, name: "", body: "" })
                }
              >
                <CirclePlus size={15} />
                {t("add")}
              </button>
              {draft.trim() && (
                <button
                  disabled={busy}
                  onClick={() =>
                    edit({ workspaceId: workspace.id, name: "", body: draft })
                  }
                >
                  <FilePlus2 size={15} />
                  {l("fromDraft")}
                </button>
              )}
            </footer>
          </div>
          {current ? (
            <section className="template-detail" key={current.id}>
              <header>
                <h3>{current.name}</h3>
                {saved && (
                  <>
                    <button
                      className="icon-button"
                      aria-label={t("edit")}
                      disabled={busy}
                      onClick={() => edit(saved)}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      className="icon-button"
                      aria-label={t("remove")}
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`${t("remove")} · ${saved.name}?`))
                          void commit(async () => {
                            await api.deleteTemplate(workspace.id, saved.id);
                            return "";
                          });
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </>
                )}
              </header>
              <div className="template-inputs">
                {fieldsToFill.map((name) => (
                  <label key={name}>
                    {name}
                    <textarea
                      rows={2}
                      maxLength={promptLimit}
                      value={values.get(name) ?? ""}
                      onChange={(e) =>
                        setValues(new Map(values).set(name, e.target.value))
                      }
                    />
                  </label>
                ))}
                <small>{l("preview")}</small>
                <pre>{preview.text}</pre>
              </div>
              {overflow && (
                <div role="alert" className="inline-error">
                  {l("full")}
                </div>
              )}
              <footer>
                <button
                  className="primary"
                  disabled={busy || overflow || preview.missing}
                  onClick={() => onInsert(preview.text)}
                >
                  {l("insert")}
                </button>
              </footer>
            </section>
          ) : (
            <p role="status">{workbenchText(locale, "noResults")}</p>
          )}
        </div>
      )}
    </dialog>
  );
}
