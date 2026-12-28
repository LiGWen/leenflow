import { LOCALES, type Locale } from "./types";

// Only public-looking HTTPS DNS names, never local literals, credentials or custom protocols.
export function webAddress(value: unknown): URL | null {
  if (
    typeof value !== "string" ||
    value.length > 4096 ||
    /[\s\\\u0000-\u001f\u007f]/.test(value) ||
    !/^https:\/\/[^/@?#]+(?:[/?#]|$)/i.test(value)
  )
    return null;
  try {
    const u = new URL(value);
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.port ||
      u.hostname.length > 253 ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(
        u.hostname,
      ) ||
      /\.(local|localhost|internal|lan|home|test|invalid|onion)$/.test(
        u.hostname,
      )
    )
      return null;
    return u;
  } catch {
    return null;
  }
}

export function stockAddress(raw: string) {
  const symbol = raw.trim().toUpperCase();
  if (/^[036]\d{5}$/.test(symbol)) {
    const market = symbol.startsWith("6") ? "sh" : "sz";
    return `https://quote.eastmoney.com/${market}${symbol}.html`;
  }
  if (/^\d{5}$/.test(symbol))
    return `https://quote.eastmoney.com/hk/${symbol}.html`;
  if (/^[A-Z]{1,5}(?:-[A-Z])?$/.test(symbol))
    return `https://finance.yahoo.com/quote/${symbol}/`;
  return null;
}

const words = {
  leisure: [
    "娱乐",
    "娛樂",
    "Leisure",
    "娯楽",
    "여가",
    "Ocio",
    "Loisirs",
    "Freizeit",
  ],
  browse: [
    "浏览器",
    "瀏覽器",
    "Browser",
    "ブラウザ",
    "브라우저",
    "Navegador",
    "Navigateur",
    "Browser",
  ],
  open: ["打开", "開啟", "Open", "開く", "열기", "Abrir", "Ouvrir", "Öffnen"],
  back: ["后退", "上一頁", "Back", "戻る", "뒤로", "Atrás", "Retour", "Zurück"],
  forward: [
    "前进",
    "下一頁",
    "Forward",
    "進む",
    "앞으로",
    "Adelante",
    "Suivant",
    "Weiter",
  ],
  reload: [
    "刷新",
    "重新整理",
    "Reload",
    "再読み込み",
    "새로고침",
    "Recargar",
    "Actualiser",
    "Neu laden",
  ],
  stop: ["停止", "停止", "Stop", "停止", "중지", "Detener", "Arrêter", "Stopp"],
  audit: [
    "本次访问",
    "本次瀏覽",
    "This session",
    "今回の履歴",
    "이번 방문",
    "Esta sesión",
    "Cette session",
    "Diese Sitzung",
  ],
  blocked: [
    "无法加载或已拦截，请检查网址和网络",
    "無法載入或已攔截，請檢查網址與網路",
    "Failed or blocked. Check URL and network.",
    "読み込み失敗またはブロック。URL と接続を確認",
    "로드 실패 또는 차단됨. 주소와 연결 확인",
    "Error o bloqueo. Revisa URL y red.",
    "Échec ou blocage. Vérifiez URL et réseau.",
    "Fehler oder blockiert. URL und Netz prüfen.",
  ],
  invalid: [
    "请输入有效的公开 HTTPS 网址",
    "請輸入有效的公開 HTTPS 網址",
    "Enter a public HTTPS address",
    "公開 HTTPS URL を入力",
    "공개 HTTPS 주소 입력",
    "Introduce una URL HTTPS pública",
    "Adresse HTTPS publique requise",
    "Öffentliche HTTPS-Adresse eingeben",
  ],
  choose: [
    "在独立窗口访问此网站？",
    "在獨立視窗造訪此網站？",
    "Visit this site in a separate window?",
    "別ウィンドウで開きますか？",
    "별도 창에서 방문할까요?",
    "¿Visitar en otra ventana?",
    "Ouvrir dans une autre fenêtre ?",
    "In eigenem Fenster öffnen?",
  ],
  cancel: [
    "取消",
    "取消",
    "Cancel",
    "キャンセル",
    "취소",
    "Cancelar",
    "Annuler",
    "Abbrechen",
  ],
} as const;
export const leisureText = (locale: Locale, key: keyof typeof words) =>
  words[key][LOCALES.indexOf(locale)];
export type BrowserState = {
  url: string;
  busy: boolean;
  back: boolean;
  forward: boolean;
  error: boolean;
  visits: string[];
  locale: Locale;
};
