import { useState } from "react";
import type { Locale } from "../shared/types";
import { translate } from "./i18n";
import { useModalDialog } from "./useModalDialog";

export default function RenameDialog({
  locale,
  title,
  onSave,
  onClose,
}: {
  locale: Locale;
  title: string;
  onSave: (value: string) => Promise<void>;
  onClose: () => void;
}) {
  const dialog = useModalDialog();
  const [value, setValue] = useState(title);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <dialog
      className="rename-chat"
      aria-label={translate(locale, "rename")}
      ref={dialog}
      onCancel={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await onSave(value.trim());
            onClose();
          } catch {
            setError(translate(locale, "error"));
            setBusy(false);
          }
        }}
      >
        <label>
          {translate(locale, "rename")}
          <input
            autoFocus
            required
            maxLength={100}
            value={value}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" onClick={onClose}>
            {translate(locale, "cancel")}
          </button>
          <button className="primary" disabled={busy || !value.trim()}>
            {translate(locale, "save")}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
