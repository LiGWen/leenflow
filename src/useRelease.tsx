import { useEffect, useRef, useState } from "react";
import { LOCALES, type Locale } from "../shared/types";
const words = {
  check: [
    "检查更新",
    "檢查更新",
    "Check for updates",
    "更新を確認",
    "업데이트 확인",
    "Buscar actualizaciones",
    "Rechercher les mises à jour",
    "Nach Updates suchen",
  ],
  auto: [
    "启动时向 GitHub 检查更新",
    "啟動時向 GitHub 檢查更新",
    "Check GitHub at startup",
    "起動時に GitHub を確認",
    "시작 시 GitHub 확인",
    "Consultar GitHub al iniciar",
    "Vérifier GitHub au démarrage",
    "Beim Start GitHub prüfen",
  ],
  latest: [
    "已是最新版本",
    "已是最新版本",
    "Up to date",
    "最新版です",
    "최신 버전",
    "Al día",
    "À jour",
    "Aktuell",
  ],
  open: [
    "前往下载",
    "前往下載",
    "Download page",
    "ダウンロード",
    "다운로드 페이지",
    "Ver descargas",
    "Téléchargements",
    "Zum Download",
  ],
  skip: [
    "跳过此版本",
    "略過此版本",
    "Skip version",
    "スキップ",
    "건너뛰기",
    "Omitir versión",
    "Ignorer",
    "Überspringen",
  ],
  failed: [
    "检查失败，请稍后重试",
    "檢查失敗，請稍後再試",
    "Check failed. Try later.",
    "確認できません。後で再試行。",
    "확인 실패. 다시 시도하세요.",
    "Error. Inténtalo después.",
    "Échec. Réessayez plus tard.",
    "Fehler. Später erneut versuchen.",
  ],
};
function preference(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function useRelease(locale: Locale) {
  const api = window.leenflow;
  const t = (key: keyof typeof words) => words[key][LOCALES.indexOf(locale)];
  const [auto, setAuto] = useState(() => preference("lf.updates") === "yes");
  const [result, setResult] = useState<
    "idle" | "checking" | "failed" | "latest"
  >("idle");
  const [available, setAvailable] = useState("");
  const started = useRef(false);
  async function check(automatic = false) {
    if (!api) return;
    setResult("checking");
    try {
      const version = await api.checkRelease();
      setResult(version ? "idle" : "latest");
      setAvailable(
        version && (!automatic || preference("lf.skip") !== version)
          ? version
          : "",
      );
    } catch {
      setResult("failed");
    }
  }
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (auto) void check(true);
  }, []);
  const prompt = available && (
    <div className="studio-row update-prompt">
      <b>LeenFlow v{available}</b>
      <button
        onClick={() =>
          void api
            ?.openExternal("https://github.com/LiGWen/leenflow/releases/latest")
            .catch(() => setResult("failed"))
        }
      >
        {t("open")}
      </button>
      <button
        onClick={() => {
          try {
            localStorage.setItem("lf.skip", available);
            setAvailable("");
          } catch {
            setResult("failed");
          }
        }}
      >
        {t("skip")}
      </button>
    </div>
  );
  const section = (
    <section className="settings-section">
      <h2>{t("check")}</h2>
      <div className="studio-row">
        <label className="check-label">
          <input
            type="checkbox"
            disabled={!api}
            checked={auto}
            onChange={(e) => {
              const value = e.target.checked;
              try {
                localStorage.setItem("lf.updates", value ? "yes" : "no");
                setAuto(value);
              } catch {
                setResult("failed");
              }
            }}
          />
          {t("auto")}
        </label>
        <button
          disabled={!api || result === "checking"}
          onClick={() => void check()}
        >
          {result === "checking" ? "…" : t("check")}
        </button>
      </div>
      {prompt}
      {result !== "idle" && result !== "checking" && (
        <p role="status">{t(result)}</p>
      )}
    </section>
  );
  return { section, prompt };
}
