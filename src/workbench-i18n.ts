import type { Locale } from "../shared/types";

const en = {
  board: "Task board",
  quickOpen: "Quick switch",
  quickHint:
    "Search titles and messages in the current workspace and project. Nothing is sent to a model.",
  quickPlaceholder: "Find a conversation…",
  noResults: "No matching conversations.",
  quickKeyboard: "↑ ↓ to select · Enter to open · Esc to close",
  viewContent: "Open in side panel",
  lines: "lines",
};
type Labels = typeof en;
const labels: Record<Locale, Labels> = {
  en,
  "zh-CN": {
    board: "任务看板",
    quickOpen: "快速切换",
    quickHint: "搜索当前工作空间和项目中的标题与消息，不会向模型发送内容。",
    quickPlaceholder: "查找对话…",
    noResults: "没有匹配的对话。",
    quickKeyboard: "↑ ↓ 选择 · Enter 打开 · Esc 关闭",
    viewContent: "侧栏查看",
    lines: "行",
  },
  "zh-TW": {
    board: "任務看板",
    quickOpen: "快速切換",
    quickHint: "搜尋目前工作空間與專案中的標題和訊息，不會向模型傳送內容。",
    quickPlaceholder: "尋找對話…",
    noResults: "沒有符合的對話。",
    quickKeyboard: "↑ ↓ 選擇 · Enter 開啟 · Esc 關閉",
    viewContent: "側欄檢視",
    lines: "行",
  },
  ja: {
    board: "タスクボード",
    quickOpen: "クイック切り替え",
    quickHint:
      "現在のワークスペースとプロジェクトのタイトルやメッセージを検索します。モデルには送信されません。",
    quickPlaceholder: "会話を検索…",
    noResults: "一致する会話はありません。",
    quickKeyboard: "↑ ↓ 選択 · Enter 開く · Esc 閉じる",
    viewContent: "サイドパネルで表示",
    lines: "行",
  },
  ko: {
    board: "작업 보드",
    quickOpen: "빠른 전환",
    quickHint:
      "현재 작업 공간과 프로젝트의 제목과 메시지를 검색합니다. 모델로 전송되지 않습니다.",
    quickPlaceholder: "대화 찾기…",
    noResults: "일치하는 대화가 없습니다.",
    quickKeyboard: "↑ ↓ 선택 · Enter 열기 · Esc 닫기",
    viewContent: "측면 패널에서 보기",
    lines: "줄",
  },
  es: {
    board: "Tablero de tareas",
    quickOpen: "Cambio rápido",
    quickHint:
      "Busca títulos y mensajes del espacio y proyecto actuales. No se envía nada a un modelo.",
    quickPlaceholder: "Buscar una conversación…",
    noResults: "No hay conversaciones coincidentes.",
    quickKeyboard: "↑ ↓ seleccionar · Enter abrir · Esc cerrar",
    viewContent: "Abrir en panel lateral",
    lines: "líneas",
  },
  fr: {
    board: "Tableau des tâches",
    quickOpen: "Navigation rapide",
    quickHint:
      "Recherchez les titres et messages de l’espace et du projet actuels. Rien n’est envoyé à un modèle.",
    quickPlaceholder: "Rechercher une conversation…",
    noResults: "Aucune conversation correspondante.",
    quickKeyboard: "↑ ↓ sélectionner · Entrée ouvrir · Échap fermer",
    viewContent: "Ouvrir dans le panneau latéral",
    lines: "lignes",
  },
  de: {
    board: "Aufgabenübersicht",
    quickOpen: "Schnellwechsel",
    quickHint:
      "Titel und Nachrichten im aktuellen Arbeitsbereich und Projekt durchsuchen. Es wird nichts an ein Modell gesendet.",
    quickPlaceholder: "Unterhaltung suchen…",
    noResults: "Keine passenden Unterhaltungen.",
    quickKeyboard: "↑ ↓ auswählen · Enter öffnen · Esc schließen",
    viewContent: "Im Seitenbereich öffnen",
    lines: "Zeilen",
  },
};
export function workbenchText(locale: Locale, key: keyof Labels): string {
  return labels[locale][key];
}
