import type { Plugin, ToolAudit } from "../shared/plugins";
import type { Locale } from "../shared/types";
import { pluginText } from "./plugin-i18n";
function local(url: string) {
  try {
    const h = new URL(url).hostname;
    return h === "localhost" || h === "[::1]" || /^127\./.test(h);
  } catch {
    return false;
  }
}
export function PluginPicker({
  plugins,
  selected,
  onChange,
  locale,
  disabled,
  localOnly,
}: {
  plugins: Plugin[];
  selected: string[];
  onChange: (ids: string[]) => void;
  locale: Locale;
  disabled?: boolean;
  localOnly?: boolean;
}) {
  const t = (key: Parameters<typeof pluginText>[1]) => pluginText(locale, key);
  return (
    <details className="plugin-picker">
      <summary>
        {t("select")} <span>{selected.length}/8</span>
      </summary>
      <p className="plugin-warning">{t("selectHint")}</p>
      <div className="plugin-options">
        {plugins
          .filter((p) => p.enabled)
          .map((p) => {
            const remote = localOnly && p.kind === "mcp" && !local(p.url);
            return (
              <label key={p.id} title={remote ? t("local") : undefined}>
                <input
                  type="checkbox"
                  checked={selected.includes(p.id)}
                  disabled={
                    disabled ||
                    remote ||
                    (!selected.includes(p.id) && selected.length >= 8)
                  }
                  onChange={(e) =>
                    onChange(
                      e.target.checked
                        ? [...selected, p.id]
                        : selected.filter((id) => id !== p.id),
                    )
                  }
                />
                <span>
                  {p.name} <small>{p.kind === "mcp" ? "MCP" : "Skill"}</small>
                </span>
              </label>
            );
          })}
        {!plugins.some((p) => p.enabled) && (
          <p className="muted">{t("empty")}</p>
        )}
      </div>
    </details>
  );
}
export function ToolCalls({
  calls,
  locale,
  onApprove,
  onCancel,
}: {
  calls: ToolAudit[];
  locale: Locale;
  onApprove?: (id: string) => void;
  onCancel?: () => void;
}) {
  const t = (key: Parameters<typeof pluginText>[1]) => pluginText(locale, key);
  if (!calls.length) return null;
  return (
    <div className="tool-call-list">
      {calls.map((call) => (
        <section className="tool-call" key={call.id}>
          <header>
            <strong>
              {call.pluginName} / <span>{call.toolName}</span>
            </strong>
            <span className="status">
              {t(call.status === "awaiting-approval" ? "waiting" : call.status)}
            </span>
          </header>
          {call.destination && (
            <p className="muted tool-destination">{call.destination}</p>
          )}
          <details>
            <summary>{t("arguments")}</summary>
            <pre>{call.arguments}</pre>
          </details>
          {call.result !== undefined && (
            <details>
              <summary>{t("result")}</summary>
              <pre>{call.result}</pre>
            </details>
          )}
          {call.error && <p role="alert">{call.error}</p>}
          {call.status === "awaiting-approval" && onApprove && (
            <div className="tool-approval">
              <p>{t("permission")}</p>
              <pre>{call.arguments}</pre>
              <button
                type="button"
                className="primary"
                onClick={() => onApprove(call.id)}
              >
                {t("approve")}
              </button>
              {onCancel && (
                <button type="button" onClick={onCancel}>
                  {t("stop")}
                </button>
              )}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
