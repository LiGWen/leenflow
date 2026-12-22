import type { Locale } from "../shared/types";
import type { MessageKey } from "./i18n";
// Long-form guidance is localized independently from product and provider names.
export const localeGuidance: Partial<
  Record<Locale, Partial<Record<MessageKey, string>>>
> = {
  ja: {
    contextNotice:
      "選択したモデルに直近10ターン、最大8万文字の履歴を送ります。古い内容は省略される場合があります。ローカルプロキシもクラウドに転送する可能性があります。",
    scanHint:
      "Ollama / LM Studio の既定のローカルポートと一部の実行ファイルを確認します。検出したソフトは実行しません。",
    imageHint:
      "6 MB 以下の PNG / JPEG / WebP。本機に保存し、モデルには送りません。",
    persistHint:
      "初期設定は無効です。有効にすると会話はこの端末に平文で保存されます。API キーはシステムの安全な保存領域で保護します。",
    security:
      "プラグイン未選択時はテキスト生成のみです。有効な MCP サービスは自身の権限で実際の操作を実行できます。提供元、送信先、引数を確認してください。生成コードも確認が必要です。",
    preview:
      "読み取り専用プレビューです。モデルやローカル機能はデスクトップ版をご利用ください。",
    projectHint:
      "プロジェクトは会話の分類です。ローカルフォルダーへのアクセス権は付与しません。",
    historyHint:
      "設定で履歴保存を有効にしない限り、会話は今回の起動中のみ保持します。",
    contextLimit:
      "1会話は最大50ターンです。別の話題は新しい会話で始めてください。",
    approvalHint:
      "今回の入力、前のステップ、上限付きの会話履歴をこの送信先に送ります。",
    secure: "システムの安全なキー保存が利用可能",
    insecure: "安全なキー保存が利用できないため、キーを保存できません。",
    activeDelete: "削除前に実行中の会話を停止してください。",
    deleteScope: "分類を削除すると、その会話も削除されます。",
    noAutoFiles: "ファイルカードは提案であり、自動編集ではありません。",
    generating: "ストリーミング応答を受信中…",
    languageHint:
      "画面と既定の応答言語です。サービスのエラーやモデル情報は原文のままの場合があります。",
    stepHint: "計画とモデル選択はルールに基づき、実測評価ではありません。",
    changeRecipient: "モデルを変更すると、履歴の送信先も変わります。",
    exportFailed: "ファイルを保存できませんでした。",
    projectDescription: "任意のプロジェクト説明",
    retry: "再試行",
    currentOnly: "このプロジェクト",
  },
  ko: {
    contextNotice:
      "선택한 모델에 최근 10회, 최대 8만 자의 기록을 보냅니다. 이전 내용은 생략될 수 있습니다. 로컬 프록시도 클라우드로 전달할 수 있습니다.",
    scanHint:
      "Ollama / LM Studio의 기본 로컬 포트와 일부 실행 파일 경로만 확인합니다. 감지된 소프트웨어는 실행하지 않습니다.",
    imageHint:
      "6 MB 이하 PNG / JPEG / WebP. 기기에만 저장하며 모델에 전송하지 않습니다.",
    persistHint:
      "기본값은 꺼짐입니다. 켜면 대화가 이 기기에 일반 텍스트로 저장됩니다. API 키는 시스템 보안 저장소로 보호됩니다.",
    security:
      "플러그인을 선택하지 않으면 텍스트만 생성합니다. 활성 MCP 서비스는 자체 권한으로 실제 작업을 수행할 수 있습니다. 출처, 수신자와 인수를 확인하고 생성 코드도 검토하세요.",
    preview:
      "읽기 전용 미리 보기입니다. 모델과 로컬 기능은 데스크톱 앱에서 사용하세요.",
    projectHint:
      "프로젝트는 대화를 분류할 뿐 로컬 폴더 접근 권한을 부여하지 않습니다.",
    historyHint:
      "설정에서 기록 저장을 켜지 않으면 현재 실행 동안만 대화가 유지됩니다.",
    contextLimit: "대화당 최대 50회입니다. 다른 주제는 새 대화를 시작하세요.",
    approvalHint:
      "현재 입력, 이전 단계 및 제한된 대화 기록을 이 모델에 전송합니다.",
    secure: "시스템 보안 키 저장소 사용 가능",
    insecure: "보안 저장소를 사용할 수 없어 키를 저장할 수 없습니다.",
    activeDelete: "삭제 전에 실행 중인 대화를 중지하세요.",
    deleteScope: "분류를 삭제하면 저장된 대화도 삭제됩니다.",
    noAutoFiles: "파일 카드는 제안이며 자동 편집이 아닙니다.",
    generating: "스트리밍 응답 수신 중…",
    languageHint:
      "인터페이스와 기본 응답 언어입니다. 서비스 오류와 모델 정보는 원문으로 표시될 수 있습니다.",
    stepHint: "계획과 모델 선택은 규칙 기반이며 실측 평가가 아닙니다.",
    changeRecipient: "모델을 바꾸면 대화 기록 수신자도 변경됩니다.",
    exportFailed: "파일을 저장하지 못했습니다.",
    projectDescription: "프로젝트 설명(선택 사항)",
    retry: "다시 시도",
    currentOnly: "현재 프로젝트",
  },
  es: {
    contextNotice:
      "Se envían al modelo hasta 10 turnos anteriores y 80.000 caracteres. El contenido antiguo puede omitirse. Los proxies locales pueden reenviar a la nube.",
    scanHint:
      "Comprueba los puertos locales predeterminados de Ollama / LM Studio y algunas rutas de ejecutables. No ejecuta el software detectado.",
    imageHint:
      "PNG / JPEG / WebP de hasta 6 MB. Se guarda localmente y no se envía a modelos.",
    persistHint:
      "Desactivado por defecto. Los mensajes se guardan en texto sin cifrar en este equipo. Las claves API siguen protegidas por el sistema.",
    security:
      "Sin complementos seleccionados, solo se genera texto. Los servicios MCP activos pueden realizar acciones reales con sus propios permisos. Revisa el origen, el destinatario, los argumentos y el código generado.",
    preview:
      "Vista previa de solo lectura. Usa la aplicación de escritorio para acceder a modelos y funciones locales.",
    projectHint:
      "Los proyectos clasifican conversaciones; no dan acceso a carpetas locales.",
    historyHint:
      "El historial solo dura esta sesión, salvo que actives su guardado en Ajustes.",
    contextLimit:
      "Máximo 50 turnos por conversación. Para otro tema, inicia una conversación nueva.",
    approvalHint:
      "Se enviarán a este destinatario el mensaje actual, los pasos previos y el historial limitado.",
    secure: "Almacenamiento seguro de claves disponible",
    insecure:
      "El almacenamiento seguro no está disponible; no se pueden guardar claves.",
    activeDelete: "Detén la conversación activa antes de eliminarla.",
    deleteScope:
      "Eliminar una categoría también elimina sus conversaciones guardadas.",
    noAutoFiles:
      "Las tarjetas de archivos son propuestas, no cambios automáticos.",
    generating: "Recibiendo respuesta en tiempo real…",
    languageHint:
      "Idioma de la interfaz y de respuesta por defecto. Los errores del servicio y metadatos pueden conservar su idioma original.",
    stepHint:
      "La planificación y selección se basan en reglas, no en pruebas de calidad.",
    changeRecipient:
      "Cambiar de modelo también cambia quién recibe el historial.",
    exportFailed: "No se pudo guardar el archivo.",
    projectDescription: "Descripción opcional del proyecto",
    retry: "Reintentar",
    currentOnly: "Este proyecto",
  },
  fr: {
    contextNotice:
      "Jusqu’à 10 tours précédents et 80 000 caractères sont envoyés au modèle. Les anciens contenus peuvent être omis. Les proxys locaux peuvent transférer vers le cloud.",
    scanHint:
      "Vérifie les ports locaux par défaut d’Ollama / LM Studio et quelques chemins exécutables. Aucun logiciel détecté n’est exécuté.",
    imageHint:
      "PNG / JPEG / WebP de 6 Mo maximum. Stocké localement, sans envoi aux modèles.",
    persistHint:
      "Désactivé par défaut. Les messages sont enregistrés en clair sur cet appareil. Les clés API restent protégées par le système.",
    security:
      "Sans extension sélectionnée, seul du texte est généré. Les services MCP actifs peuvent agir avec leurs propres autorisations. Vérifiez la source, le destinataire, les arguments et le code généré.",
    preview:
      "Aperçu en lecture seule. Utilisez l’application de bureau pour les modèles et les fonctions locales.",
    projectHint:
      "Les projets classent les conversations sans autoriser l’accès aux dossiers locaux.",
    historyHint:
      "L’historique dure uniquement cette session, sauf activation dans les paramètres.",
    contextLimit:
      "50 tours maximum par conversation. Commencez une nouvelle conversation pour un autre sujet.",
    approvalHint:
      "Le message actuel, les étapes précédentes et un historique limité seront envoyés à ce destinataire.",
    secure: "Stockage sécurisé des clés disponible",
    insecure:
      "Stockage sécurisé indisponible ; les clés ne peuvent pas être enregistrées.",
    activeDelete: "Arrêtez la conversation active avant de la supprimer.",
    deleteScope:
      "Supprimer une catégorie supprime aussi ses conversations enregistrées.",
    noAutoFiles:
      "Les cartes de fichiers sont des propositions, pas des modifications automatiques.",
    generating: "Réception de la réponse en continu…",
    languageHint:
      "Langue de l’interface et des réponses par défaut. Les erreurs du service et métadonnées peuvent rester dans leur langue d’origine.",
    stepHint:
      "La planification et la sélection reposent sur des règles, pas sur des mesures de qualité.",
    changeRecipient:
      "Changer de modèle change aussi le destinataire de l’historique.",
    exportFailed: "Impossible d’enregistrer le fichier.",
    projectDescription: "Description du projet, facultative",
    retry: "Réessayer",
    currentOnly: "Ce projet",
  },
  de: {
    contextNotice:
      "Bis zu 10 vorherige Runden und 80.000 Zeichen werden an das Modell gesendet. Ältere Inhalte können entfallen. Lokale Proxys können an die Cloud weiterleiten.",
    scanHint:
      "Prüft die lokalen Standardports von Ollama / LM Studio sowie einige Programmpfade. Erkannte Programme werden nicht ausgeführt.",
    imageHint:
      "PNG / JPEG / WebP bis 6 MB. Wird lokal gespeichert und nicht an Modelle gesendet.",
    persistHint:
      "Standardmäßig aus. Nachrichten werden im Klartext auf diesem Gerät gespeichert. API-Schlüssel bleiben durch den sicheren Systemspeicher geschützt.",
    security:
      "Ohne ausgewählte Plugins wird nur Text erzeugt. Aktive MCP-Dienste können mit eigenen Berechtigungen echte Aktionen ausführen. Quelle, Empfänger, Argumente und generierten Code prüfen.",
    preview:
      "Schreibgeschützte Vorschau. Modelle und lokale Funktionen sind in der Desktop-App verfügbar.",
    projectHint:
      "Projekte ordnen Gespräche zu, gewähren aber keinen Zugriff auf lokale Ordner.",
    historyHint:
      "Ohne Aktivierung in den Einstellungen bleibt der Verlauf nur für diese Sitzung erhalten.",
    contextLimit:
      "Maximal 50 Runden pro Gespräch. Für ein anderes Thema ein neues Gespräch starten.",
    approvalHint:
      "Die aktuelle Nachricht, vorherige Schritte und der begrenzte Gesprächsverlauf werden an diesen Empfänger gesendet.",
    secure: "Sicherer Schlüsselspeicher verfügbar",
    insecure:
      "Sicherer Speicher nicht verfügbar; Schlüssel können nicht gespeichert werden.",
    activeDelete: "Vor dem Löschen das aktive Gespräch stoppen.",
    deleteScope:
      "Das Löschen einer Zuordnung entfernt auch deren gespeicherte Gespräche.",
    noAutoFiles: "Dateikarten sind Vorschläge, keine automatischen Änderungen.",
    generating: "Streaming-Antwort wird empfangen…",
    languageHint:
      "Sprache der Oberfläche und Standardantworten. Dienstfehler und Modellmetadaten können in der Ursprungssprache bleiben.",
    stepHint:
      "Planung und Modellauswahl basieren auf Regeln, nicht auf gemessener Qualität.",
    changeRecipient:
      "Ein Modellwechsel ändert auch den Empfänger des Verlaufs.",
    exportFailed: "Datei konnte nicht gespeichert werden.",
    projectDescription: "Optionale Projektbeschreibung",
    retry: "Erneut versuchen",
    currentOnly: "Dieses Projekt",
  },
  "zh-TW": {
    contextNotice:
      "最多將最近 10 回合、8 萬字元歷史傳送給所選模型，超出內容可能省略。本機代理可能轉送雲端。",
    scanHint:
      "只檢查 Ollama / LM Studio 預設回環連接埠及有限程式路徑。探索不代表授權，也不會執行程式。",
    imageHint: "支援 6 MB 以內 PNG / JPEG / WebP，僅本機儲存，不傳給模型。",
    persistHint:
      "預設關閉。開啟後對話以明文儲存在本機，API Key 仍由系統安全儲存保護。",
    security:
      "未選取外掛時僅產生文字。啟用的 MCP 服務可依其自身權限執行真實操作，請核查來源、接收位址和呼叫參數；產生的程式碼仍需自行核查。",
    preview: "目前為唯讀網頁預覽。請開啟桌面程式使用模型與本機功能。",
    projectHint: "專案僅用於分類對話，不會授予本機資料夾存取權限。",
    historyHint: "預設僅保留本次工作階段，跨重新啟動儲存請至設定開啟歷史。",
    contextLimit: "每個對話最多 50 回合；不同主題建議新增對話。",
    approvalHint: "目前輸入、前序步驟與有限長度歷史會傳給此模型。",
    secure: "系統安全儲存可用",
    insecure: "系統安全儲存不可用，無法儲存密鑰。",
    activeDelete: "請先停止活動對話，再刪除記錄。",
    deleteScope: "刪除分類時會同時刪除其中儲存的對話。",
    noAutoFiles: "檔案卡片為建議內容，不會自動修改檔案。",
    generating: "正在接收串流回覆…",
    languageHint: "設定介面與預設回覆語言。服務錯誤、模型資訊可能維持原文。",
    stepHint: "步驟規劃與選模採用規則，不代表實測能力排名。",
    changeRecipient: "更換模型也會更換歷史內容接收方。",
    exportFailed: "檔案儲存失敗。",
    projectDescription: "專案描述（選填）",
    retry: "重試",
    confirmDelete: "確定刪除此項與對話記錄？此操作無法復原。",
    keyHint: "留白將保留已儲存密鑰。",
    clearKey: "清除原密鑰",
    noModels: "開始對話前，請先新增並啟用模型連線。",
    loading: "正在載入…",
    error: "操作失敗，請重試。",
    notice: "提示",
    required: "請填寫所有必填內容。",
  },
};
