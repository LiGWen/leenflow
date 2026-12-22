import { useState, useRef, useEffect, type FormEvent } from "react";
import { Plus, Puzzle, Upload, LoaderCircle } from "lucide-react";
import type { Plugin, PluginInput } from "../shared/plugins";
import type { Locale, LeenFlowAPI } from "../shared/types";
import { pluginText } from "./plugin-i18n";
export default function PluginsPage({
  plugins,
  locale,
  api,
  onChanged,
  onError,
}: {
  plugins: Plugin[];
  locale: Locale;
  api: LeenFlowAPI | undefined;
  onChanged: () => Promise<void>;
  onError: (e: unknown) => void;
}) {
  const t = (key: Parameters<typeof pluginText>[1]) => pluginText(locale, key);
  const [editor, setEditor] = useState<PluginInput | null>(null);
  const [busy, setBusy] = useState("");
  const operation = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (editor) dialog.current?.showModal();
    else dialog.current?.close();
  }, [editor]);
  const perform = async (id: string, action: () => Promise<unknown>) => {
    if (operation.current) return;
    operation.current = true;
    setBusy(id);
    try {
      await action();
      await onChanged();
    } catch (e) {
      onError(e);
    } finally {
      operation.current = false;
      setBusy("");
    }
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!api || !editor) return;
    void perform("save", async () => {
      await api.saveMcpPlugin(editor);
      setEditor(null);
    });
  };
  return (
    <div className="page-content plugins-page">
      <div className="page-title">
        <div>
          <h1>
            <Puzzle size={24} /> {t("plugins")}
          </h1>
          <p>{t("intro")}</p>
        </div>
        <div className="plugin-actions">
          <button
            type="button"
            disabled={!api || !!busy}
            onClick={() => void perform("import", () => api!.importSkill())}
          >
            <Upload size={16} />
            {t("import")}
          </button>
          <button
            type="button"
            className="primary"
            disabled={!api || !!busy}
            onClick={() => setEditor({ name: "", url: "", enabled: false })}
          >
            <Plus size={16} />
            {t("add")}
          </button>
        </div>
      </div>
      <p className="plugin-warning">{t("boundary")}</p>
      <div className="plugin-grid">
        {plugins.map((plugin) => (
          <article className="plugin-card" key={plugin.id}>
            <header>
              <div>
                <small>{plugin.kind === "mcp" ? "MCP · HTTP" : "Skill"}</small>
                <h2>{plugin.name}</h2>
              </div>
              <span className="status">
                {t(plugin.enabled ? "enabled" : "disabled")}
              </span>
            </header>
            <p className="muted">
              {plugin.kind === "mcp" ? plugin.url : plugin.description}
            </p>
            {plugin.kind === "mcp" ? (
              <>
                <small>
                  {t("tools")}: {plugin.tools.length}
                  {plugin.hasToken ? ` · ${t("tokenSaved")}` : ""}
                </small>
                <details>
                  <summary>{t("tools")}</summary>
                  {plugin.tools.map((tool) => (
                    <div className="plugin-tool" key={tool.name}>
                      <strong>{tool.name}</strong>
                      <p>{tool.description}</p>
                      <pre>{JSON.stringify(tool.inputSchema, null, 2)}</pre>
                    </div>
                  ))}
                </details>
              </>
            ) : (
              <details>
                <summary>{t("preview")}</summary>
                <pre>{plugin.content}</pre>
              </details>
            )}
            <div className="plugin-actions">
              {plugin.kind === "mcp" && (
                <>
                  <button
                    type="button"
                    disabled={!api || !!busy}
                    onClick={() =>
                      setEditor({
                        id: plugin.id,
                        name: plugin.name,
                        url: plugin.url,
                        enabled: plugin.enabled,
                        token: "",
                        clearToken: false,
                      })
                    }
                  >
                    {t("edit")}
                  </button>
                  <button
                    type="button"
                    disabled={!api || !!busy}
                    onClick={() =>
                      void perform(plugin.id, () =>
                        api!.refreshPlugin(plugin.id),
                      )
                    }
                  >
                    {busy === plugin.id && (
                      <LoaderCircle className="spin" size={14} />
                    )}
                    {t("connect")}
                  </button>
                  {busy === plugin.id && (
                    <button
                      type="button"
                      onClick={() =>
                        void api
                          ?.cancelPluginConnection(plugin.id)
                          .catch(onError)
                      }
                    >
                      {t("cancelConnect")}
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                disabled={!api || !!busy}
                onClick={() =>
                  void perform("toggle", () =>
                    api!.setPluginEnabled(plugin.id, !plugin.enabled),
                  )
                }
              >
                {t(plugin.enabled ? "disable" : "enable")}
              </button>
              <button
                type="button"
                disabled={!api || !!busy}
                onClick={() => {
                  if (window.confirm(t("confirmDelete")))
                    void perform("delete", () => api!.deletePlugin(plugin.id));
                }}
              >
                {t("remove")}
              </button>
            </div>
          </article>
        ))}
      </div>
      <dialog
        ref={dialog}
        className="plugin-dialog"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) setEditor(null);
        }}
        aria-labelledby="plugin-editor-title"
      >
        {editor && (
          <form onSubmit={save}>
            <h2 id="plugin-editor-title">{t(editor.id ? "edit" : "add")}</h2>
            <label>
              {t("name")}
              <input
                autoFocus
                required
                maxLength={80}
                value={editor.name}
                onChange={(e) => setEditor({ ...editor, name: e.target.value })}
              />
            </label>
            <label>
              {t("url")}
              <input
                required
                type="url"
                maxLength={2048}
                placeholder="https://example.com/mcp"
                value={editor.url}
                onChange={(e) => setEditor({ ...editor, url: e.target.value })}
              />
            </label>
            <label>
              {t("token")}
              <input
                type="password"
                autoComplete="new-password"
                maxLength={8192}
                value={editor.token ?? ""}
                onChange={(e) =>
                  setEditor({ ...editor, token: e.target.value })
                }
              />
            </label>
            {editor.id && (
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={editor.clearToken ?? false}
                  onChange={(e) =>
                    setEditor({ ...editor, clearToken: e.target.checked })
                  }
                />
                {t("clear")}
              </label>
            )}
            <p className="muted">{t("intro")}</p>
            <div className="plugin-actions">
              <button
                type="button"
                disabled={!!busy}
                onClick={() => setEditor(null)}
              >
                {t("cancel")}
              </button>
              <button
                type="submit"
                className="primary"
                disabled={!api || !!busy}
              >
                {t("save")}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
