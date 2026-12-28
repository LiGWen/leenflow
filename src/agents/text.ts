import { LOCALES, type Locale } from "../../shared/types";
const words = {
  graph:
    "执行图|執行圖|Execution graph|実行グラフ|실행 그래프|Grafo de ejecución|Graphe d’exécution|Ablaufgraph",
  replan:
    "重新规划|重新規劃|Replan|再計画|다시 계획|Replanificar|Replanifier|Neu planen",
  replay:
    "从此节点重跑|從此節點重跑|Rerun from here|ここから再実行|여기부터 재실행|Repetir desde aquí|Relancer ici|Ab hier wiederholen",
  reused:
    "复用结果|重用結果|Reused|再利用|재사용|Reutilizado|Réutilisé|Wiederverwendet",
  branch:
    "创建新任务，逐步确认，可能产生新费用。|建立新任務，逐步確認，可能收費。|New task with step approval. Charges may apply.|新規タスク・逐次確認。料金発生の場合あり。|새 작업, 단계별 확인. 요금 발생 가능.|Nueva tarea con confirmación, posible coste.|Nouvelle tâche avec confirmation, frais possibles.|Neue Aufgabe mit Bestätigung. Kosten möglich.",
  collaborate:
    "规划并协作|規劃並協作|Plan and collaborate|計画と協働|계획 및 협업|Planificar y colaborar|Planifier et collaborer|Planen und zusammenarbeiten",
  adjustPlan: '前两项完成后调整剩余分工（多一次评估，最多 8 项分工）|前兩項後調整分工（另加一次評估，最多 8 項）|Revise remaining work after two tasks (one extra check, up to 8 tasks)|2件後に計画調整（確認1回追加、最大8件）|두 작업 후 재조정 (검토 1회 추가, 최대 8개)|Reajustar tras dos tareas (una revisión extra, hasta 8 tareas)|Réviser après deux tâches (un contrôle en plus, 8 tâches max.)|Nach zwei Aufgaben neu planen (eine Prüfung extra, bis zu 8 Aufgaben)',
  adaptive:
    "总控复核并按结果调整任务（可能额外收费）|總控覆核並依結果調整任務（可能額外收費）|Review and adapt tasks to results (extra charges possible)|結果を確認して調整（追加費用あり）|결과 검토 및 작업 조정 (추가 비용 가능)|Revisar y ajustar tareas (posibles cargos extra)|Réviser et ajuster les tâches (frais possibles)|Ergebnisse prüfen und Aufgaben anpassen (evtl. Mehrkosten)",
  teamHint:
    "首位成员规划并汇总，成员间分享目标和依赖结果。常规 4–10 次请求，开启复核另加 1–4 次，可能收费。无插件或记忆。|首位成員規劃並彙整，分享目標和相依結果。4–10 次，覆核另加 1–4 次，可能收費。無外掛或記憶。|First member plans and merges. Goal and dependency results shared. 4–10 calls (+1–4 with review), charges possible. No tools or memory.|先頭が計画・統合。目標と依存結果を共有。4–10 回（確認時 +1–4）、有料の場合あり。ツール・記憶なし。|첫 구성원이 계획 및 종합. 목표와 의존 결과 공유. 4–10회 (검토 +1–4), 과금 가능. 도구와 기억 없음.|Primero planifica y resume. Se comparten meta y dependencias. 4–10 llamadas (+1–4 al revisar), posible coste. Sin herramientas ni memoria.|Le premier planifie et synthétise. Objectif et dépendances partagés. 4–10 appels (+1–4 avec révision) potentiellement payants. Sans outils ni mémoire.|Erstes Mitglied plant und bündelt. Ziel und Abhängigkeiten werden geteilt. 4–10 evtl. kostenpflichtige Aufrufe (+1–4 bei Prüfung). Keine Tools oder Erinnerungen.",
  agents:
    "智能体中心|智能體中心|Agents|エージェント|에이전트|Agentes|Agents|Agenten",
  memory:
    "长期记忆|長期記憶|Memory|長期記憶|장기 기억|Memoria|Mémoire|Gedächtnis",
  teams: "我的团队|我的團隊|Teams|チーム|팀|Equipos|Équipes|Teams",
  shared:
    "项目共享|專案共用|Shared in project|プロジェクト共有|프로젝트 공유|Compartida|Partagée|Projektweit",
  avatar: "头像|頭像|Avatar|アイコン|아이콘|Avatar|Avatar|Symbol",
  role: "身份与职责|身分與職責|Role and duties|役割|역할|Función|Rôle|Rolle",
  scope:
    "当前项目 · 本机明文保存，勿填密钥|目前專案 · 本機明文，勿填密鑰|Current project · Local plain text, no secrets|現在のプロジェクト・平文保存、秘密情報不可|현재 프로젝트 · 평문 저장, 비밀 제외|Proyecto · Texto local sin secretos|Projet · Texte local, sans secrets|Projekt · Lokaler Klartext, keine Geheimnisse",
  attach:
    "本轮附加 · 将发送并进入对话记录|本輪附加 · 將傳送並記入對話|Attach this turn · Sent and added to chat|今回送信し履歴に追加|이번 전송 및 대화에 포함|Enviar e incluir en el chat|Envoyer et ajouter au chat|Senden und im Chat erfassen",
  suggest:
    "从本项目对话提取候选|從專案對話擷取候選|Suggest from project chats|会話から候補を抽出|대화에서 제안|Sugerir desde chats|Suggérer depuis les chats|Aus Chats vorschlagen",
  allow:
    "可选插件（每次另选）|可選外掛（每次另選）|Allowed plugins · opt in each time|許可プラグイン・毎回選択|허용 플러그인 · 매회 선택|Plugins permitidos por turno|Extensions autorisées par tour|Erlaubte Plugins pro Runde",
  import:
    "导入角色 JSON|匯入角色 JSON|Import role JSON|役割 JSON を読込|역할 JSON 가져오기|Importar JSON|Importer JSON|JSON laden",
  review:
    "预览与发送|預覽與傳送|Review and send|確認と送信|확인 및 전송|Revisar y enviar|Vérifier et envoyer|Prüfen und senden",
  none: "暂无内容|尚無內容|Nothing here yet|未登録|아직 없음|Sin datos|Aucune donnée|Noch leer",
  reset:
    "恢复预设|恢復預設|Reset preset|初期化|초기화|Restaurar|Restaurer|Zurücksetzen",
};
export const txt = (locale: Locale, key: keyof typeof words) =>
  words[key].split("|")[LOCALES.indexOf(locale)];
