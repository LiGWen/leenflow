import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Activity,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  Code2,
  Compass,
  Copy,
  Cpu,
  FileText,
  Globe2,
  History,
  Layers3,
  LayoutGrid,
  LoaderCircle,
  LockKeyhole,
  MessageSquare,
  MoreHorizontal,
  Network,
  Pencil,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Unplug,
  X,
  Zap,
} from "lucide-react";
import type {
  AgentTask,
  AppState,
  DiscoveryItem,
  ExecutionMode,
  Provider,
  ProviderInput,
  ProviderKind,
  Settings,
  TaskStep,
  TaskStatus,
} from "../shared/types";

type Page = "workspace" | "tasks" | "models" | "discovery" | "settings";
const api = window.leenflow;
const initial: AppState = {
  providers: [],
  tasks: [],
  settings: {
    executionMode: "confirm",
    localOnly: false,
    preferredProviderId: "",
    persistHistory: false,
  },
  version: "0.1.0",
  platform: "win32",
  secureStorageAvailable: false,
};
const navigation: { id: Page; title: string; icon: typeof LayoutGrid }[] = [
  { id: "workspace", title: "工作台", icon: LayoutGrid },
  { id: "tasks", title: "任务记录", icon: History },
  { id: "models", title: "模型与连接", icon: Network },
  { id: "discovery", title: "本机发现", icon: Compass },
];
const statusLabels: Record<TaskStatus, string> = {
  ready: "准备就绪",
  running: "进行中",
  "awaiting-approval": "等待确认",
  completed: "已完成",
  failed: "执行失败",
  cancelled: "已取消",
};
const kinds: Record<ProviderKind, string> = {
  "openai-compatible": "OpenAI 兼容",
  anthropic: "Anthropic",
  gemini: "Google Gemini",
};
const presets = [
  {
    name: "OpenAI",
    kind: "openai-compatible" as const,
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4.1",
    subtitle: "Chat Completions",
  },
  {
    name: "Anthropic",
    kind: "anthropic" as const,
    baseUrl: "https://api.anthropic.com",
    model: "",
    subtitle: "Claude · Messages",
  },
  {
    name: "Google Gemini",
    kind: "gemini" as const,
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    model: "",
    subtitle: "GenerateContent",
  },
  {
    name: "DeepSeek",
    kind: "openai-compatible" as const,
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
    subtitle: "OpenAI 兼容接口",
  },
];
const examples = [
  {
    icon: FileText,
    name: "写出好内容",
    text: "从一个想法，到一篇好文章",
    prompt:
      "帮我写一篇介绍 AI 如何改善日常工作的文章，面向普通读者，语气自然，给出具体例子。",
    color: "violet",
  },
  {
    icon: Activity,
    name: "理清复杂信息",
    text: "梳理思路，发现新的视角",
    prompt:
      "帮我对比远程办公和现场办公的优缺点，然后写一份适合小团队的建议报告。请区分事实和需要核实的判断。",
    color: "blue",
  },
  {
    icon: Code2,
    name: "实现小小创意",
    text: "让 AI 帮你迈出编程第一步",
    prompt:
      "帮我编写一个简单的 HTML 番茄钟页面，包含开始、暂停和重置按钮，并解释如何保存和运行。",
    color: "orange",
  },
];
function errorText(error: unknown) {
  return error instanceof Error
    ? error.message.replace(
        /^Error invoking remote method '[^']+': (?:Error: )?/,
        "",
      )
    : "操作失败，请重试。";
}
function dateText(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
function Badge({
  children,
  tone = "",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
function Brand({ small = false }: { small?: boolean }) {
  return (
    <div className={`brand ${small ? "small" : ""}`}>
      <span className="brand-symbol">
        <Layers3 size={small ? 22 : 27} strokeWidth={2} />
      </span>
      {!small && (
        <div>
          <strong>
            灵流<span>LeenFlow</span>
          </strong>
          <span className="brand-caption">你的多模型 AI 工作台</span>
        </div>
      )}
    </div>
  );
}
function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`toggle ${checked ? "on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

export default function App() {
  const [state, setState] = useState(initial);
  const [page, setPage] = useState<Page>("workspace");
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(Boolean(api));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [prompt, setPrompt] = useState("");
  const [mode, setMode] = useState<ExecutionMode>("confirm");
  const [localOnly, setLocalOnly] = useState(false);
  const [preferred, setPreferred] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [editor, setEditor] = useState<ProviderInput | null>(null);
  const [discovery, setDiscovery] = useState<DiscoveryItem[] | null>(null);
  const [scanning, setScanning] = useState(false);
  const [filter, setFilter] = useState("");
  const textarea = useRef<HTMLTextAreaElement>(null);
  const refresh = async () => {
    if (api) setState(await api.getState());
  };
  useEffect(() => {
    if (!api) return;
    let active = true;
    api
      .getState()
      .then((next) => {
        if (active) {
          setState(next);
          setMode(next.settings.executionMode);
          setLocalOnly(next.settings.localOnly);
          setPreferred(next.settings.preferredProviderId);
        }
      })
      .catch((e) => setError(errorText(e)))
      .finally(() => setLoading(false));
    const off = api.onTaskUpdated((task) => {
      if (active)
        setState((s) => ({
          ...s,
          tasks: [task, ...s.tasks.filter((t) => t.id !== task.id)].sort(
            (a, b) => b.createdAt.localeCompare(a.createdAt),
          ),
        }));
    });
    return () => {
      active = false;
      off();
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(timeout);
  }, [notice]);
  const perform = async (action: () => Promise<unknown>, message?: string) => {
    setError("");
    try {
      await action();
      if (message) setNotice(message);
    } catch (e) {
      setError(errorText(e));
    }
  };
  const saveSettings = async (patch: Partial<Settings>) => {
    if (!api) return;
    const settings = await api.updateSettings(patch);
    setState((s) => ({ ...s, settings }));
  };
  const currentTask = state.tasks.find((t) => t.id === selectedId);
  const enabledProviders = state.providers.filter(
    (p) => p.enabled && (!localOnly || p.local),
  );
  const activeTasks = state.tasks.filter((t) =>
    ["running", "awaiting-approval", "ready"].includes(t.status),
  );
  const newTask = () => {
    setPage("workspace");
    setSelectedId("");
    setTimeout(() => textarea.current?.focus(), 0);
  };
  const openTask = (task: AgentTask) => {
    setSelectedId(task.id);
    setPage("tasks");
  };
  const startTask = async () => {
    if (!api || !prompt.trim() || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const task = await api.createTask({
        prompt: prompt.trim(),
        mode,
        localOnly,
        preferredProviderId: preferred,
      });
      setState((s) => ({
        ...s,
        tasks: [task, ...s.tasks.filter((t) => t.id !== task.id)],
      }));
      setSelectedId(task.id);
      setPage("tasks");
      setPrompt("");
      await api.startTask(task.id);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSubmitting(false);
    }
  };
  const newProvider = (preset?: (typeof presets)[number]) =>
    setEditor({
      name: preset?.name ?? "",
      kind: preset?.kind ?? "openai-compatible",
      baseUrl: preset?.baseUrl ?? "",
      model: preset?.model ?? "",
      apiKey: "",
      enabled: true,
    });
  const scan = () =>
    perform(async () => {
      if (!api) return;
      setScanning(true);
      try {
        setDiscovery(await api.discover());
      } finally {
        setScanning(false);
      }
    });
  const title = {
    workspace: "工作台",
    tasks: "任务记录",
    models: "模型与连接",
    discovery: "本机发现",
    settings: "设置",
  }[page];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <button className="new-task" onClick={newTask}>
          <Plus size={18} /> 发起新任务 <span>↗</span>
        </button>
        <div className="nav-label">工作空间</div>
        <nav aria-label="主导航">
          {navigation.map(({ id, title: name, icon: Icon }) => (
            <button
              key={id}
              aria-current={page === id ? "page" : undefined}
              className={`nav-item ${page === id ? "active" : ""}`}
              onClick={() => {
                setPage(id);
                setSelectedId("");
              }}
            >
              <Icon size={18} />
              <span>{name}</span>
              {id === "tasks" && activeTasks.length > 0 && (
                <i>{activeTasks.length}</i>
              )}
              {page === id && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="recent-heading">
          <span>最近任务</span>
          <button
            className="icon-button"
            aria-label="查看所有任务"
            onClick={() => {
              setPage("tasks");
              setSelectedId("");
            }}
          >
            <MoreHorizontal size={17} />
          </button>
        </div>
        <div className="recent-list">
          {state.tasks.slice(0, 5).map((task) => (
            <button
              key={task.id}
              onClick={() => openTask(task)}
              className={selectedId === task.id ? "selected" : ""}
            >
              <MessageSquare size={14} />
              <span>{task.title}</span>
              {task.status === "running" && <span className="live-dot" />}
            </button>
          ))}
          {state.tasks.length === 0 && <p>好想法，从第一个任务开始。</p>}
        </div>
        <div className="sidebar-bottom">
          <button className="local-card" onClick={() => setPage("discovery")}>
            <span className="local-icon">
              <Cpu size={19} />
            </span>
            <span>
              <strong>发现你的 AI 工具</strong>
              <small>连接本机模型，释放更多可能</small>
            </span>
            <ChevronRight size={15} />
          </button>
          <button
            className={`nav-item ${page === "settings" ? "active" : ""}`}
            onClick={() => setPage("settings")}
          >
            <Settings2 size={18} />
            <span>设置</span>
            <small>v{state.version}</small>
          </button>
          <div className="profile">
            <span className="avatar">L</span>
            <div>
              <strong>Leen 的工作空间</strong>
              <small>
                <span className="live-dot" /> 本地优先 · 自由连接
              </small>
            </div>
            <ShieldCheck size={18} />
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            工作空间 <ChevronRight size={14} />
            <strong>{title}</strong>
          </div>
          <div className="topbar-actions">
            <span className="version-badge">开发预览 0.1</span>
            <button
              className="text-button"
              onClick={() =>
                perform(async () => {
                  await api?.openExternal("https://github.com/LiGWen/leenflow");
                })
              }
              disabled={!api}
            >
              <BookOpen size={15} /> 项目主页 <ArrowRight size={13} />
            </button>
          </div>
        </header>
        {!api && (
          <div className="preview-banner">
            <Compass size={16} />
            <span>
              浏览器只读预览 · 真实模型调用、密钥保存和本机发现，请使用桌面版。
            </span>
          </div>
        )}
        {error && (
          <div role="alert" className="alert error">
            <span>{error}</span>
            <button
              className="icon-button"
              aria-label="关闭错误"
              onClick={() => setError("")}
            >
              <X size={16} />
            </button>
          </div>
        )}
        {notice && (
          <div role="status" className="toast">
            <CheckCircle2 size={17} />
            {notice}
          </div>
        )}
        <main className={`main-content page-${page}`}>
          {loading ? (
            <div className="loading">
              <LoaderCircle className="spin" />
              正在打开你的工作空间…
            </div>
          ) : (
            <>
              {page === "workspace" && (
                <>
                  <section className="welcome">
                    <div className="eyebrow">
                      <span className="mini-spark">
                        <Sparkles size={13} />
                      </span>{" "}
                      少一点繁琐，多一点可能
                    </div>
                    <h1>
                      你好，今天想完成什么<span>？</span>
                    </h1>
                    <p>从一个想法开始，让合适的 AI 帮你向前一步。</p>
                    <div className="composer">
                      <label className="sr-only" htmlFor="task-prompt">
                        描述你的任务
                      </label>
                      <textarea
                        ref={textarea}
                        id="task-prompt"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        maxLength={24000}
                        placeholder="写一份方案、梳理一个难题，或实现一个小创意…"
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                            e.preventDefault();
                            void startTask();
                          }
                        }}
                      />
                      <div className="composer-hint">
                        <Sparkles size={14} />{" "}
                        灵流会按任务类型推荐连接，并展示处理步骤
                      </div>
                      <div className="composer-footer">
                        <div className="composer-tools">
                          <label className="model-select">
                            <Bot size={16} />
                            <select
                              aria-label="任务模型"
                              value={preferred}
                              onChange={(e) => setPreferred(e.target.value)}
                            >
                              <option value="">规则推荐模型</option>
                              {enabledProviders.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} · {p.model}
                                </option>
                              ))}
                            </select>
                            <ChevronDown size={13} />
                          </label>
                          <span className="divider" />
                          <button
                            className={`privacy-button ${localOnly ? "enabled" : ""}`}
                            aria-pressed={localOnly}
                            onClick={() => {
                              setLocalOnly(!localOnly);
                              if (
                                !localOnly &&
                                !state.providers.find((p) => p.id === preferred)
                                  ?.local
                              )
                                setPreferred("");
                            }}
                          >
                            <ShieldCheck size={15} />
                            仅本机
                          </button>
                        </div>
                        <button
                          className="submit-task"
                          aria-label="开始任务"
                          onClick={() => void startTask()}
                          disabled={
                            !api ||
                            !prompt.trim() ||
                            !enabledProviders.length ||
                            submitting
                          }
                        >
                          {submitting ? (
                            <LoaderCircle size={20} className="spin" />
                          ) : (
                            <ArrowUp size={21} />
                          )}
                        </button>
                      </div>
                    </div>
                    <div className="below-composer">
                      <div
                        className="mode-switch"
                        role="group"
                        aria-label="执行模式"
                      >
                        <button
                          aria-pressed={mode === "confirm"}
                          className={mode === "confirm" ? "chosen" : ""}
                          onClick={() => setMode("confirm")}
                        >
                          <ShieldCheck size={14} />
                          逐步确认
                        </button>
                        <button
                          aria-pressed={mode === "auto"}
                          className={mode === "auto" ? "chosen" : ""}
                          onClick={() => setMode("auto")}
                        >
                          <Zap size={14} />
                          自动执行
                        </button>
                      </div>
                      <span>
                        {mode === "confirm"
                          ? "每次调用模型前，由你决定"
                          : "自动调用所选范围内的模型，可能产生 API 费用"}
                      </span>
                      <kbd>Ctrl ↵</kbd>
                    </div>
                    {api && enabledProviders.length === 0 && (
                      <button
                        className="setup-nudge"
                        onClick={() => setPage("models")}
                      >
                        <Plus size={15} />
                        先连接一个模型，开始你的第一个任务
                        <ArrowRight size={14} />
                      </button>
                    )}
                  </section>
                  <section className="inspiration">
                    <div className="section-heading">
                      <h2>不妨从这里开始</h2>
                      <span>灵感不设限</span>
                    </div>
                    <div className="example-grid">
                      {examples.map(
                        ({
                          icon: Icon,
                          name,
                          text,
                          prompt: examplePrompt,
                          color,
                        }) => (
                          <button
                            className="example-card"
                            key={name}
                            onClick={() => {
                              setPrompt(examplePrompt);
                              textarea.current?.focus();
                            }}
                          >
                            <span className={`example-icon ${color}`}>
                              <Icon size={21} />
                            </span>
                            <ArrowRight className="card-arrow" size={16} />
                            <strong>{name}</strong>
                            <span>{text}</span>
                          </button>
                        ),
                      )}
                    </div>
                  </section>
                  <section className="connections-strip">
                    <div className="connection-art">
                      <Network size={25} />
                      <span />
                      <span />
                    </div>
                    <div>
                      <h3>你的模型，你来选择。</h3>
                      <p>
                        连接云端大模型或本机 AI，自由搭建自己的智能工作空间。
                      </p>
                    </div>
                    <button
                      className="secondary-button"
                      onClick={() => setPage("models")}
                    >
                      管理连接
                      <ArrowRight size={15} />
                    </button>
                  </section>
                  <div className="workspace-footnote">
                    <LockKeyhole size={13} />
                    密钥由系统加密保存<span>·</span>
                    当前支持文本任务，文件与工具操作将逐步开放
                  </div>
                </>
              )}
              {page === "models" && (
                <>
                  <PageHeading
                    eyebrow="连接，无需设限"
                    title="让合适的模型，为你所用"
                    description="使用你自己的 API 账户。连接保存在本机，按需切换，不绑定单一服务商。"
                    action={
                      <button
                        className="primary-button"
                        disabled={!api}
                        onClick={() => newProvider()}
                      >
                        <Plus size={17} />
                        添加连接
                      </button>
                    }
                  />
                  <div className="stat-row">
                    <Stat
                      label="已配置连接"
                      value={state.providers.length}
                      icon={<Network size={19} />}
                    />
                    <Stat
                      label="已启用模型"
                      value={state.providers.filter((p) => p.enabled).length}
                      icon={<Bot size={19} />}
                    />
                    <Stat
                      label="本机连接"
                      value={state.providers.filter((p) => p.local).length}
                      icon={<Cpu size={19} />}
                    />
                  </div>
                  <div className="section-heading">
                    <h2>我的连接</h2>
                    <span>密钥不在界面中回显</span>
                  </div>
                  {state.providers.length ? (
                    <div className="provider-grid">
                      {state.providers.map((provider) => (
                        <ProviderCard
                          key={provider.id}
                          provider={provider}
                          disabled={!api}
                          onEdit={() => setEditor({ ...provider, apiKey: "" })}
                          onDelete={() =>
                            perform(async () => {
                              if (
                                confirm(
                                  `删除连接“${provider.name}”？历史任务记录不会删除。`,
                                )
                              ) {
                                await api!.deleteProvider(provider.id);
                                await refresh();
                              }
                            })
                          }
                          onTest={() =>
                            perform(async () => {
                              const result = await api!.testProvider(
                                provider.id,
                              );
                              setNotice(result.message);
                            })
                          }
                        />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      icon={<Unplug size={28} />}
                      title="还没有连接模型"
                      description="从下面选择一个服务商，或添加任意兼容接口。"
                      action={
                        <button
                          className="secondary-button"
                          onClick={() => newProvider()}
                          disabled={!api}
                        >
                          <Plus size={16} />
                          添加第一个连接
                        </button>
                      }
                    />
                  )}
                  <div className="section-heading spaced">
                    <h2>快速连接</h2>
                    <span>模型名称请以服务商当前文档为准</span>
                  </div>
                  <div className="preset-grid">
                    {presets.map((preset, index) => (
                      <button
                        key={preset.name}
                        className="preset-card"
                        disabled={!api}
                        onClick={() => newProvider(preset)}
                      >
                        <span className={`provider-mark mark-${index}`}>
                          {index === 0 ? (
                            <Bot size={22} />
                          ) : index === 1 ? (
                            "A"
                          ) : index === 2 ? (
                            <Sparkles size={22} />
                          ) : (
                            "D"
                          )}
                        </span>
                        <span>
                          <strong>{preset.name}</strong>
                          <small>{preset.subtitle}</small>
                        </span>
                        <Plus size={16} />
                      </button>
                    ))}
                  </div>
                  <div className="info-box">
                    <ShieldCheck size={19} />
                    <div>
                      <strong>每一次连接，都由你掌控</strong>
                      <p>
                        远程服务需使用
                        HTTPS。模型调用按服务商标准计费，聊天会员通常不包含 API
                        额度。改变服务域名后，需要重新输入或清除原密钥。
                      </p>
                    </div>
                  </div>
                </>
              )}
              {page === "tasks" && (
                <>
                  {currentTask ? (
                    <TaskDetail
                      task={currentTask}
                      providers={state.providers}
                      onBack={() => setSelectedId("")}
                      onApprove={(providerId) =>
                        perform(async () =>
                          api?.approveStep(currentTask.id, providerId),
                        )
                      }
                      onCancel={() =>
                        perform(async () => api?.cancelTask(currentTask.id))
                      }
                      onStart={() =>
                        perform(async () => api?.startTask(currentTask.id))
                      }
                      onCopy={() => setNotice("结果已复制")}
                    />
                  ) : (
                    <>
                      <PageHeading
                        eyebrow="每一步，都清晰可见"
                        title="你的任务记录"
                        description="查看任务进展、模型选择与生成结果。当前只支持文本任务。"
                        action={
                          <button className="primary-button" onClick={newTask}>
                            <Plus size={17} />
                            新任务
                          </button>
                        }
                      />
                      <div className="task-list-toolbar">
                        <div className="tabs">
                          {["全部任务", "进行中", "已完成"].map((name) => (
                            <button
                              key={name}
                              className={
                                filter === name ||
                                (!filter && name === "全部任务")
                                  ? "active"
                                  : ""
                              }
                              onClick={() => setFilter(name)}
                            >
                              {name}
                            </button>
                          ))}
                        </div>
                        <Badge>
                          <ShieldCheck size={12} />
                          {state.settings.persistHistory
                            ? "已开启本机历史保存"
                            : "仅当前会话"}
                        </Badge>
                      </div>
                      {state.tasks.filter((t) =>
                        filter === "进行中"
                          ? ["running", "awaiting-approval", "ready"].includes(
                              t.status,
                            )
                          : filter === "已完成"
                            ? t.status === "completed"
                            : true,
                      ).length ? (
                        <div className="task-list">
                          {state.tasks
                            .filter((t) =>
                              filter === "进行中"
                                ? [
                                    "running",
                                    "awaiting-approval",
                                    "ready",
                                  ].includes(t.status)
                                : filter === "已完成"
                                  ? t.status === "completed"
                                  : true,
                            )
                            .map((task) => (
                              <div key={task.id} className="task-list-item">
                                <button
                                  className="task-row-main"
                                  onClick={() => openTask(task)}
                                >
                                  <span
                                    className={`task-status-icon ${task.status}`}
                                  >
                                    {task.status === "running" ? (
                                      <LoaderCircle
                                        className="spin"
                                        size={20}
                                      />
                                    ) : task.status === "completed" ? (
                                      <CheckCircle2 size={20} />
                                    ) : task.status === "awaiting-approval" ? (
                                      <Clock3 size={20} />
                                    ) : (
                                      <MessageSquare size={20} />
                                    )}
                                  </span>
                                  <span>
                                    <strong>{task.title}</strong>
                                    <small>
                                      {dateText(task.createdAt)}
                                      <span>·</span>
                                      {task.steps.length} 个步骤<span>·</span>
                                      {task.mode === "auto"
                                        ? "自动执行"
                                        : "逐步确认"}
                                    </small>
                                  </span>
                                  <Badge tone={task.status}>
                                    {statusLabels[task.status]}
                                  </Badge>
                                  <ChevronRight size={17} />
                                </button>
                                {![
                                  "ready",
                                  "running",
                                  "awaiting-approval",
                                ].includes(task.status) && (
                                  <button
                                    className="icon-button delete-button"
                                    aria-label={`删除任务 ${task.title}`}
                                    onClick={() =>
                                      perform(async () => {
                                        if (
                                          confirm(
                                            "删除这条任务记录？此操作无法撤销。",
                                          )
                                        ) {
                                          await api?.deleteTask(task.id);
                                          await refresh();
                                        }
                                      })
                                    }
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                )}
                              </div>
                            ))}
                        </div>
                      ) : (
                        <EmptyState
                          icon={<History size={29} />}
                          title="让第一个想法开始行动"
                          description="你的任务与结果会出现在这里，每一步都可以回看。"
                          action={
                            <button
                              className="primary-button"
                              onClick={newTask}
                            >
                              <Plus size={16} />
                              发起新任务
                            </button>
                          }
                        />
                      )}
                    </>
                  )}
                </>
              )}
              {page === "discovery" && (
                <>
                  <PageHeading
                    eyebrow="发现身边的 AI"
                    title="连接电脑里的更多可能"
                    description="经你点击后，检查已支持的本机服务端口与有限的工具路径。不会扫描整个磁盘。"
                    action={
                      <button
                        className="primary-button"
                        onClick={() => void scan()}
                        disabled={!api || scanning}
                      >
                        {scanning ? (
                          <LoaderCircle size={17} className="spin" />
                        ) : (
                          <Search size={17} />
                        )}
                        {scanning
                          ? "正在发现…"
                          : discovery
                            ? "重新扫描"
                            : "开始发现"}
                      </button>
                    }
                  />
                  <div className="discovery-hero">
                    <div className="radar">
                      <Cpu size={34} />
                      <i />
                      <i />
                    </div>
                    <div>
                      <Badge tone="green">
                        <ShieldCheck size={12} />
                        由你授权，本机发现
                      </Badge>
                      <h2>已经安装的工具，也值得被看见。</h2>
                      <p>
                        支持检测 Ollama、LM Studio 默认服务，以及部分常见 AI
                        命令行工具。
                        <br />
                        发现模型后手动导入，才会参与任务推荐。
                      </p>
                    </div>
                  </div>
                  {!discovery ? (
                    <EmptyState
                      icon={<Compass size={28} />}
                      title={
                        scanning
                          ? "正在检查本机服务…"
                          : "准备好发现你的 AI 了吗？"
                      }
                      description="不会读取其他软件的 API Key 或登录信息，也不会自动运行发现的程序。"
                    />
                  ) : (
                    <>
                      <div className="section-heading">
                        <h2>发现结果</h2>
                        <span>服务连接与软件安装状态分别展示</span>
                      </div>
                      <div className="discovery-grid">
                        {discovery.map((item) => (
                          <div key={item.id} className="discovery-card">
                            <div className="discovery-title">
                              <span className="tool-icon">
                                {item.category === "local-service" ? (
                                  <Cpu size={22} />
                                ) : (
                                  <Code2 size={22} />
                                )}
                              </span>
                              <div>
                                <strong>{item.name}</strong>
                                <small>
                                  {item.category === "local-service"
                                    ? "本机模型服务"
                                    : "工具启动文件"}
                                </small>
                              </div>
                              <Badge
                                tone={
                                  item.status === "connected"
                                    ? "green"
                                    : item.status === "detected"
                                      ? "blue"
                                      : ""
                                }
                              >
                                {item.status === "connected"
                                  ? "可连接"
                                  : item.status === "detected"
                                    ? "已发现"
                                    : "未发现可用项"}
                              </Badge>
                            </div>
                            <p>{item.detail}</p>
                            {item.models.map((model) => {
                              const imported = state.providers.some(
                                (p) =>
                                  p.baseUrl === item.baseUrl &&
                                  p.model === model,
                              );
                              return (
                                <div className="discovered-model" key={model}>
                                  <span>
                                    <Bot size={14} />
                                    {model}
                                  </span>
                                  <button
                                    className="text-button"
                                    disabled={imported}
                                    onClick={() =>
                                      perform(async () => {
                                        await api!.saveProvider({
                                          name: `${item.name} · ${model}`,
                                          kind: "openai-compatible",
                                          baseUrl: item.baseUrl!,
                                          model,
                                          enabled: true,
                                        });
                                        await refresh();
                                      }, "模型已导入，可在工作台选择。")
                                    }
                                  >
                                    {imported ? (
                                      <>
                                        <Check size={14} />
                                        已导入
                                      </>
                                    ) : (
                                      <>
                                        <Plus size={14} />
                                        导入
                                      </>
                                    )}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                  <div className="info-box">
                    <Compass size={19} />
                    <div>
                      <strong>发现，不等于接管</strong>
                      <p>
                        启动文件仅表示可能已安装，本版本不会调用第三方 AI
                        工具。默认端口未响应也不代表未安装；自定义服务地址可在“模型与连接”手动添加。
                      </p>
                    </div>
                  </div>
                </>
              )}
              {page === "settings" && (
                <>
                  <PageHeading
                    eyebrow="按你的习惯工作"
                    title="你的工作台，你做主"
                    description="设置默认处理方式与数据保存偏好。新的默认设置会应用于之后创建的任务。"
                  />
                  <div className="settings-group">
                    <h2>
                      <Zap size={18} />
                      任务偏好
                    </h2>
                    <SettingRow
                      title="默认执行模式"
                      description="逐步确认会在每次模型调用前等待你同意。"
                    >
                      <select
                        className="input compact"
                        disabled={!api}
                        value={state.settings.executionMode}
                        onChange={(e) =>
                          perform(async () => {
                            const value = e.target.value as ExecutionMode;
                            await saveSettings({ executionMode: value });
                            setMode(value);
                          })
                        }
                      >
                        <option value="confirm">逐步确认</option>
                        <option value="auto">自动执行</option>
                      </select>
                    </SettingRow>
                    <SettingRow
                      title="默认仅本机处理"
                      description="仅向回环地址连接发送任务；本机网关的后续转发无法由灵流保证。"
                    >
                      <Toggle
                        checked={state.settings.localOnly}
                        label="默认仅本机处理"
                        disabled={!api}
                        onChange={(value) =>
                          perform(async () => {
                            const patch: Partial<Settings> = {
                              localOnly: value,
                            };
                            if (
                              value &&
                              !state.providers.find(
                                (p) =>
                                  p.id === state.settings.preferredProviderId,
                              )?.local
                            ) {
                              patch.preferredProviderId = "";
                              setPreferred("");
                            }
                            await saveSettings(patch);
                            setLocalOnly(value);
                          })
                        }
                      />
                    </SettingRow>
                    <SettingRow
                      title="默认模型"
                      description="指定后优先使用该连接；选择规则推荐，按任务类型匹配。"
                    >
                      <select
                        className="input compact"
                        disabled={!api}
                        value={state.settings.preferredProviderId}
                        onChange={(e) =>
                          perform(async () => {
                            await saveSettings({
                              preferredProviderId: e.target.value,
                            });
                            setPreferred(e.target.value);
                          })
                        }
                      >
                        <option value="">规则推荐</option>
                        {state.providers
                          .filter(
                            (p) =>
                              p.enabled &&
                              (!state.settings.localOnly || p.local),
                          )
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                    </SettingRow>
                  </div>
                  <div className="settings-group">
                    <h2>
                      <ShieldCheck size={18} />
                      隐私与保存
                    </h2>
                    <SettingRow
                      title="在本机保存任务历史"
                      description="默认关闭。开启后任务原文与结果以明文写入本机；关闭将移除磁盘中的历史，当前会话仍可查看。"
                    >
                      <Toggle
                        checked={state.settings.persistHistory}
                        disabled={!api}
                        label="在本机保存任务历史"
                        onChange={(value) =>
                          perform(async () => {
                            if (
                              !value ||
                              confirm(
                                "任务原文和生成结果会以明文保存在本机，可能包含敏感信息。确定开启？",
                              )
                            )
                              await saveSettings({ persistHistory: value });
                          })
                        }
                      />
                    </SettingRow>
                    <SettingRow
                      title="API Key 安全存储"
                      description="密钥通过系统保护加密保存，不在页面中回显。"
                    >
                      <Badge tone={state.secureStorageAvailable ? "green" : ""}>
                        <LockKeyhole size={13} />
                        {api
                          ? state.secureStorageAvailable
                            ? "系统存储可用"
                            : "系统存储不可用"
                          : "桌面版可用"}
                      </Badge>
                    </SettingRow>
                    <SettingRow
                      title="网络与代理"
                      description="模型请求使用系统代理配置。当前未提供独立代理设置或内置 VPN。"
                    >
                      <Badge>跟随系统</Badge>
                    </SettingRow>
                  </div>
                  <div className="about-card">
                    <Brand />
                    <p>让每个人，都能拥有自己的 AI 工作台。</p>
                    <span>开发预览 v{state.version} · Windows x64</span>
                    <button
                      className="text-button"
                      disabled={!api}
                      onClick={() =>
                        perform(async () =>
                          api?.openExternal(
                            "https://github.com/LiGWen/leenflow/issues",
                          ),
                        )
                      }
                    >
                      反馈建议
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </main>
      </div>
      {editor && (
        <ProviderEditor
          value={editor}
          secure={state.secureStorageAvailable}
          onClose={() => setEditor(null)}
          onSave={async (input) => {
            await api!.saveProvider(input);
            await refresh();
            setEditor(null);
            setNotice("模型连接已保存");
          }}
        />
      )}
    </div>
  );
}

function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
function Stat({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: ReactNode;
}) {
  return (
    <div className="stat">
      <span className="stat-icon">{icon}</span>
      <div>
        <strong>{value}</strong>
        <span>{label}</span>
      </div>
    </div>
  );
}
function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">{icon}</span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
function SettingRow({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="setting-row">
      <div>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
      {children}
    </div>
  );
}
function ProviderCard({
  provider,
  onEdit,
  onDelete,
  onTest,
  disabled,
}: {
  provider: Provider;
  onEdit: () => void;
  onDelete: () => void;
  onTest: () => Promise<void>;
  disabled: boolean;
}) {
  const [testing, setTesting] = useState(false);
  return (
    <div className="provider-card">
      <div className="provider-card-top">
        <span className="provider-mark">
          {provider.local ? <Cpu size={23} /> : <Bot size={23} />}
        </span>
        <div>
          <h3>{provider.name}</h3>
          <span>{kinds[provider.kind]}</span>
        </div>
        <Badge tone={provider.enabled ? "green" : ""}>
          {provider.enabled ? "已启用" : "已禁用"}
        </Badge>
      </div>
      <div className="model-name">
        <Bot size={14} />
        {provider.model}
      </div>
      <p className="provider-url" title={provider.baseUrl}>
        {provider.baseUrl}
      </p>
      <div className="provider-meta">
        <Badge>
          {provider.local ? (
            <>
              <Cpu size={12} />
              本机连接
            </>
          ) : (
            <>
              <Globe2 size={12} />
              云端接口
            </>
          )}
        </Badge>
        <span>
          <LockKeyhole size={12} />
          {provider.hasApiKey ? "已保存密钥" : "未配置密钥"}
        </span>
      </div>
      <div className="provider-actions">
        <button
          className="text-button"
          disabled={disabled || testing}
          onClick={async () => {
            setTesting(true);
            try {
              await onTest();
            } finally {
              setTesting(false);
            }
          }}
        >
          {testing ? (
            <LoaderCircle className="spin" size={14} />
          ) : (
            <Activity size={14} />
          )}
          {testing ? "测试中…" : "测试连接"}
        </button>
        <span />
        <button
          className="icon-button"
          disabled={disabled}
          aria-label={`编辑 ${provider.name}`}
          onClick={onEdit}
        >
          <Pencil size={15} />
        </button>
        <button
          className="icon-button delete-button"
          disabled={disabled}
          aria-label={`删除 ${provider.name}`}
          onClick={onDelete}
        >
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  );
}
function ProviderEditor({
  value,
  secure,
  onClose,
  onSave,
}: {
  value: ProviderInput;
  secure: boolean;
  onClose: () => void;
  onSave: (input: ProviderInput) => Promise<void>;
}) {
  const [form, setForm] = useState(value);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLInputElement>("input")?.focus();
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
      if (event.key !== "Tab") return;
      const nodes = [
        ...(dialogRef.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)",
        ) ?? []),
      ];
      const first = nodes[0],
        last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("keydown", handler);
      previous?.focus();
    };
  }, [onClose, saving]);
  const patch = <K extends keyof ProviderInput>(
    key: K,
    val: ProviderInput[K],
  ) => setForm((f) => ({ ...f, [key]: val }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave(form);
    } catch (e) {
      setError(errorText(e));
      setSaving(false);
    }
  };
  return (
    <div className="modal-backdrop">
      <div
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="provider-editor-title"
      >
        <div className="modal-heading">
          <span className="modal-icon">
            <Network size={23} />
          </span>
          <button
            className="icon-button"
            onClick={onClose}
            disabled={saving}
            aria-label="关闭连接配置"
          >
            <X size={19} />
          </button>
        </div>
        <h2 id="provider-editor-title">
          {form.id ? "编辑模型连接" : "连接你的 AI 模型"}
        </h2>
        <p>配置保存于本机，你可以随时修改或删除。</p>
        <form onSubmit={submit}>
          <label className="form-field">
            连接名称
            <input
              className="input"
              required
              maxLength={80}
              placeholder="例如：我的 DeepSeek"
              value={form.name}
              onChange={(e) => patch("name", e.target.value)}
            />
          </label>
          <label className="form-field">
            接口类型
            <select
              className="input"
              value={form.kind}
              onChange={(e) => patch("kind", e.target.value as ProviderKind)}
            >
              {Object.entries(kinds).map(([kind, name]) => (
                <option value={kind} key={kind}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            API 服务地址
            <input
              className="input mono"
              required
              type="url"
              maxLength={2048}
              placeholder="https://api.example.com/v1"
              value={form.baseUrl}
              onChange={(e) => patch("baseUrl", e.target.value)}
            />
            <small>
              填写 API 根地址，而非聊天网页。HTTP 仅支持本机回环地址。
            </small>
          </label>
          <label className="form-field">
            模型名称
            <input
              className="input mono"
              required
              maxLength={200}
              placeholder="以服务商公布的模型 ID 为准"
              value={form.model}
              onChange={(e) => patch("model", e.target.value)}
            />
          </label>
          <label className="form-field">
            API Key<span className="optional">本机无鉴权服务可留空</span>
            <input
              className="input mono"
              type="password"
              autoComplete="new-password"
              maxLength={8192}
              placeholder={
                form.id ? "留空保留已保存的密钥" : "输入你的 API Key"
              }
              value={form.apiKey ?? ""}
              onChange={(e) => patch("apiKey", e.target.value)}
              disabled={!secure}
            />
            <small>
              {secure
                ? "密钥由系统加密保存，不会在页面回显。"
                : "系统安全存储不可用，暂不能保存密钥。"}
            </small>
          </label>
          {form.id && (
            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={form.clearApiKey ?? false}
                onChange={(e) => patch("clearApiKey", e.target.checked)}
              />
              清除原先保存的密钥
            </label>
          )}
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => patch("enabled", e.target.checked)}
            />
            启用此连接，允许用于任务推荐
          </label>
          {error && (
            <div role="alert" className="inline-error">
              {error}
            </div>
          )}
          <div className="modal-footer">
            <button
              type="button"
              className="secondary-button"
              disabled={saving}
              onClick={onClose}
            >
              取消
            </button>
            <button className="primary-button" type="submit" disabled={saving}>
              {saving ? (
                <LoaderCircle className="spin" size={16} />
              ) : (
                <Check size={16} />
              )}
              保存连接
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
function TaskDetail({
  task,
  providers,
  onBack,
  onApprove,
  onCancel,
  onStart,
  onCopy,
}: {
  task: AgentTask;
  providers: Provider[];
  onBack: () => void;
  onApprove: (providerId?: string) => Promise<void>;
  onCancel: () => Promise<void>;
  onStart: () => Promise<void>;
  onCopy: () => void;
}) {
  const [override, setOverride] = useState("");
  const [busy, setBusy] = useState(false);
  const [copyError, setCopyError] = useState("");
  useEffect(
    () => setOverride(""),
    [task.id, task.steps.find((s) => s.status === "awaiting-approval")?.id],
  );
  const action = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };
  const waiting = task.steps.find((s) => s.status === "awaiting-approval");
  const receiver = providers.find(
    (p) => p.id === (override || waiting?.providerId),
  );
  return (
    <div className="task-detail">
      <button className="text-button back-button" onClick={onBack}>
        ← 返回任务记录
      </button>
      <div className="task-detail-heading">
        <div>
          <div className="eyebrow">
            {task.mode === "auto" ? "自动执行" : "逐步确认"}
            <span>·</span>
            {dateText(task.createdAt)}
          </div>
          <h1>{task.title}</h1>
        </div>
        <Badge tone={task.status}>
          {task.status === "running" && (
            <LoaderCircle className="spin" size={13} />
          )}
          {statusLabels[task.status]}
        </Badge>
      </div>
      <div className="task-prompt">
        <MessageSquare size={17} />
        <p>{task.prompt}</p>
      </div>
      <div className="task-disclosure">
        <ShieldCheck size={15} />
        {task.localOnly
          ? "此任务仅允许本机回环连接。"
          : "模型会接收本任务文本和已完成步骤的输出。"}{" "}
        当前只生成文本，不会操作文件、终端或浏览器。
      </div>
      <div className="steps-list">
        {task.steps.map((step, index) => (
          <StepCard key={step.id} step={step} index={index} />
        ))}
      </div>
      {waiting && (
        <div className="approval-card">
          <div className="approval-title">
            <ShieldCheck size={21} />
            <div>
              <h3>下一步，等你确认</h3>
              <p>即将执行「{waiting.title}」</p>
            </div>
          </div>
          <label className="form-field">
            本次使用的模型
            <select
              className="input"
              value={override || waiting.providerId}
              onChange={(e) => setOverride(e.target.value)}
            >
              {providers
                .filter((p) => p.enabled && (!task.localOnly || p.local))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.model}
                  </option>
                ))}
            </select>
          </label>
          <p className="approval-disclosure">
            {receiver?.local
              ? "将发送到本机连接。"
              : "将发送到云端服务，可能产生 API 费用。"}
            发送内容包括你的原始任务和前序步骤的全部输出。
            {receiver && (
              <span className="receiver-url">接收地址：{receiver.baseUrl}</span>
            )}
          </p>
          <button
            className="primary-button"
            disabled={busy || !receiver?.enabled}
            onClick={() => void action(() => onApprove(override || undefined))}
          >
            {busy ? (
              <LoaderCircle size={16} className="spin" />
            ) : (
              <Check size={16} />
            )}
            确认并执行这一步
          </button>
        </div>
      )}
      {task.error && (
        <div className="inline-error" role="alert">
          {task.error}
        </div>
      )}
      <div className="task-bottom-actions">
        {task.status === "ready" && (
          <button
            className="primary-button"
            disabled={busy}
            onClick={() => void action(onStart)}
          >
            开始执行
            <ArrowRight size={15} />
          </button>
        )}
        {["ready", "running", "awaiting-approval"].includes(task.status) && (
          <button
            className="secondary-button"
            disabled={busy}
            onClick={() => void action(onCancel)}
          >
            <Square size={14} />
            取消任务
          </button>
        )}
        {task.steps.some((s) => s.output) && (
          <button
            className="secondary-button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(
                  task.steps
                    .filter((s) => s.output)
                    .map((s) => `${s.title}\n\n${s.output}`)
                    .join("\n\n——\n\n"),
                );
                onCopy();
              } catch {
                setCopyError("复制失败，请手动选择结果复制。");
              }
            }}
          >
            <Copy size={15} />
            复制结果
          </button>
        )}
      </div>
      {copyError && (
        <p role="alert" className="inline-error">
          {copyError}
        </p>
      )}
    </div>
  );
}
function StepCard({ step, index }: { step: TaskStep; index: number }) {
  return (
    <section className={`step-card ${step.status}`}>
      <div className="step-heading">
        <span className="step-number">
          {step.status === "completed" ? (
            <Check size={16} />
          ) : step.status === "running" ? (
            <LoaderCircle className="spin" size={16} />
          ) : (
            index + 1
          )}
        </span>
        <h3>{step.title}</h3>
        <Badge tone={step.status}>
          {step.status === "pending" ? "待执行" : statusLabels[step.status]}
        </Badge>
      </div>
      <div className="step-model">
        <Bot size={14} />
        <strong>{step.providerName}</strong>
        <span>{step.model}</span>
        <Badge>{step.local ? "本机" : "云端"}</Badge>
      </div>
      <p className="step-reason">
        <Sparkles size={13} />
        {step.reason}
      </p>
      {step.output && (
        <div className="step-output">
          {step.output}
          {step.status === "running" && <span className="typing-cursor" />}
        </div>
      )}
      {step.status === "running" && !step.output && (
        <div className="generating">
          <span />
          <span />
          <span />
          正在等待模型响应…
        </div>
      )}
      {step.error && <div className="inline-error">{step.error}</div>}
    </section>
  );
}
