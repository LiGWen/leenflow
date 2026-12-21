import { Fragment, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  FileCode2,
  PanelRightOpen,
} from "lucide-react";
import { copyText } from "./clipboard";
import ArtifactDrawer from "./ArtifactDrawer";
import { workbenchText } from "./workbench-i18n";
import type { Locale } from "../shared/types";
import { translate } from "./i18n";
export interface OutputPart {
  kind: "markdown" | "artifact";
  content: string;
  language?: string;
  name?: string;
}
export function splitOutput(text: string): OutputPart[] {
  const parts: OutputPart[] = [];
  const fence = /^( {0,3})(`{3,}|~{3,})([^\n]*)\n/gm;
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = fence.exec(text))) {
    if (match.index < cursor) continue;
    const marker = match[2];
    const after = fence.lastIndex;
    const closing = new RegExp(
      `^ {0,3}${marker[0] === "`" ? "`" : "~"}{${marker.length},}[ \\t]*$`,
      "gm",
    );
    closing.lastIndex = after;
    const end = closing.exec(text);
    if (match.index > cursor)
      parts.push({
        kind: "markdown",
        content: text.slice(cursor, match.index),
      });
    const info = match[3].trim();
    const file = info.match(/(?:filename|file|title)=["']?([^"'\s]+)/i)?.[1];
    const language =
      info.split(/\s+/)[0]?.replace(/[^a-zA-Z0-9+#.-]/g, "") || "text";
    parts.push({
      kind: "artifact",
      content: text.slice(after, end?.index ?? text.length).replace(/\n$/, ""),
      language,
      name:
        file ||
        `snippet-${parts.filter((p) => p.kind === "artifact").length + 1}.${({ typescript: "ts", javascript: "js", python: "py", markdown: "md", html: "html", css: "css", json: "json", tsx: "tsx", jsx: "jsx", java: "java", sql: "sql", bash: "sh" } as Record<string, string>)[language] ?? "txt"}`,
    });
    cursor = end ? end.index + end[0].length : text.length;
    fence.lastIndex = cursor;
    if (!end) break;
  }
  if (cursor < text.length)
    parts.push({ kind: "markdown", content: text.slice(cursor) });
  return parts;
}
function Artifact({
  part,
  locale,
  onNotice,
  onError,
}: {
  part: OutputPart;
  locale: Locale;
  onNotice: (v: string) => void;
  onError: (e: unknown) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [viewing, setViewing] = useState(false);
  const t = (k: Parameters<typeof translate>[1]) => translate(locale, k);
  return (
    <section className="artifact-card">
      <header>
        <FileCode2 size={19} />
        <div>
          <strong>{part.name}</strong>
          <small>
            {t("artifact")} · {part.language} ·{" "}
            {part.content.split("\n").length} {workbenchText(locale, "lines")}
          </small>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label={`${workbenchText(locale, "viewContent")} ${part.name}`}
          onClick={() => setViewing(true)}
        >
          <PanelRightOpen size={16} />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={`${t("copy")} ${part.name}`}
          onClick={() =>
            void copyText(part.content)
              .then(() => {
                setCopied(true);
                onNotice(t("copied"));
                setTimeout(() => setCopied(false), 1800);
              })
              .catch(onError)
          }
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
        </button>
        <button
          type="button"
          className="icon-button"
          disabled={typeof window === "undefined" || !window.leenflow}
          aria-label={`${t("export")} ${part.name}`}
          onClick={() =>
            void window.leenflow
              ?.exportArtifact({ name: part.name!, content: part.content })
              .then((saved) => {
                if (saved) onNotice(t("exported"));
              })
              .catch(onError)
          }
        >
          <Download size={16} />
        </button>
      </header>
      <p>{t("artifactNotice")}</p>
      <details>
        <summary>
          {t("expand")}
          <ChevronDown size={15} />
        </summary>
        <pre>
          <code>{part.content}</code>
        </pre>
      </details>
      {viewing && (
        <ArtifactDrawer
          part={part}
          locale={locale}
          onClose={() => setViewing(false)}
          onNotice={onNotice}
          onError={onError}
        />
      )}
    </section>
  );
}
export default function MessageOutput({
  text,
  locale,
  onNotice,
  onError,
}: {
  text: string;
  locale: Locale;
  onNotice: (v: string) => void;
  onError: (e: unknown) => void;
}) {
  return (
    <div className="message-output step-output">
      {splitOutput(text).map((part, index) => (
        <Fragment key={index}>
          {part.kind === "artifact" ? (
            <Artifact
              part={part}
              locale={locale}
              onNotice={onNotice}
              onError={onError}
            />
          ) : (
            <div className="markdown">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                skipHtml
                components={{
                  a: ({ children }) => (
                    <span className="untrusted-link">{children}</span>
                  ),
                  img: ({ alt }) => (
                    <span className="image-placeholder">
                      [{alt || "Image"}]
                    </span>
                  ),
                }}
              >
                {part.content}
              </ReactMarkdown>
            </div>
          )}
        </Fragment>
      ))}
    </div>
  );
}
