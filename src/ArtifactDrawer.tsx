import { useState } from "react";
import { Copy, Download, X } from "lucide-react";
import type { Locale } from "../shared/types";
import type { OutputPart } from "./MessageOutput";
import { copyText } from "./clipboard";
import { translate } from "./i18n";
import { workbenchText } from "./workbench-i18n";
import { useModalDialog } from "./useModalDialog";
import "./workbench.css";

export default function ArtifactDrawer({
  part,
  locale,
  onClose,
  onNotice,
  onError,
}: {
  part: OutputPart;
  locale: Locale;
  onClose: () => void;
  onNotice: (text: string) => void;
  onError: (error: unknown) => void;
}) {
  const dialog = useModalDialog();
  const [message, setMessage] = useState("");
  const notify = (text: string) => {
    setMessage(text);
    onNotice(text);
  };
  const fail = (error: unknown) => {
    setMessage(error instanceof Error ? error.message : String(error));
    onError(error);
  };
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);
  return (
    <dialog
      ref={dialog}
      className="artifact-drawer"
      aria-labelledby="artifact-drawer-title"
      aria-describedby="artifact-drawer-notice"
      onCancel={onClose}
    >
      <header className="drawer-heading">
        <div>
          <h2 id="artifact-drawer-title">{part.name}</h2>
          <small>
            {part.language} · {part.content.split("\n").length}{" "}
            {workbenchText(locale, "lines")}
          </small>
        </div>
        <button
          type="button"
          autoFocus
          className="icon-button"
          aria-label={t("close")}
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </header>
      <p id="artifact-drawer-notice">{t("artifactNotice")}</p>
      <div className="drawer-actions">
        <button
          type="button"
          onClick={() =>
            void copyText(part.content)
              .then(() => notify(t("copied")))
              .catch(fail)
          }
        >
          <Copy size={16} />
          {t("copy")}
        </button>
        <button
          type="button"
          disabled={typeof window === "undefined" || !window.leenflow}
          onClick={() =>
            void window.leenflow
              ?.exportArtifact({ name: part.name!, content: part.content })
              .then((saved) => {
                if (saved) notify(t("exported"));
              })
              .catch(fail)
          }
        >
          <Download size={16} />
          {t("export")}
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      <pre tabIndex={0} aria-label={t("artifact")}>
        <code>{part.content}</code>
      </pre>
    </dialog>
  );
}
