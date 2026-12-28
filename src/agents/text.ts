import { LOCALES, type Locale } from "../../shared/types";
const words = {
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
