import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  BookOpen,
  Download,
  Pin,
  PinOff,
  Redo2,
  PenLine,
  Code2,
  Scale,
  Languages,
  ClipboardList,
  Braces,
} from "lucide-react";
import { appendPrompt, promptLimit } from "../shared/templates";
import { useDrafts } from "./useDrafts";
import { historyMatches, transcript } from "./history";
import { byPin, retainTasks } from "../shared/retention";
import { libraryText } from "./library-i18n";
import TemplateLibrary from "./TemplateLibrary";
import RenameDialog from "./RenameDialog";
import {
  ArrowDown,
  ArrowUp,
  Bot,
  Check,
  ChevronRight,
  Compass,
  Copy,
  Folder,
  FolderPlus,
  Globe2,
  History,
  Columns3,
  Layers3,
  LoaderCircle,
  MessageSquare,
  MoreHorizontal,
  Network,
  Pencil,
  Plus,
  Puzzle,
  Search,
  Settings2,
  ShieldCheck,
  Square,
  Trash2,
  X,
} from "lucide-react";
import {
  LOCALES,
  THEMES,
  type AgentTask,
  type AppState,
  type DiscoveryItem,
  type ExecutionMode,
  type Locale,
  type Project,
  type ProviderInput,
  type Settings,
  type Theme,
  type Workspace,
} from "../shared/types";
import { languageNames, translate, type MessageKey } from "./i18n";
import { copyText } from "./clipboard";
import MessageOutput from "./MessageOutput";
import PluginsPage from "./PluginsPage";
import { PluginPicker, ToolCalls } from "./TaskPlugins";
import { pluginText } from "./plugin-i18n";
import "./plugins.css";
import QuickSwitch from "./QuickSwitch";
import TaskBoard from "./TaskBoard";
import { workbenchText } from "./workbench-i18n";
import "./release.css";
import "./library.css";
import { Columns2, Workflow, ChartColumn, Files, FolderCode } from 'lucide-react';
import { ComparePage } from './ComparePage';
import { WorkflowPage } from './WorkflowPage';
import { KnowledgePage, CodeWorkspace } from './LocalFiles';
import { RoutingPanel } from './RoutingPanel';
import { UsagePage } from './UsagePage';
import { studioText } from './studio-i18n';
import './studio.css';
import { Gamepad2 } from 'lucide-react';
import { desktopText } from '../shared/desktop';
import { leisureText } from '../shared/leisure';
import { lazy, Suspense } from 'react';
import { useRelease } from './useRelease';
import { removeLibrary } from './local-library';
import { txt } from './agents/text';
import { forgetScope } from './agents/data';
import { ExecutionGraph } from './agents/ExecutionGraph';
import { AgentCenter } from './agents/AgentCenter';
import './desktop.css';
const Arcade = lazy(() => import('./games/Arcade'));
type View = 'everyday' | 'pro' | 'develop';
function initialView(): View {
  try {
    const saved = localStorage.getItem('lf.view');
    if (saved === 'everyday' || saved === 'develop') return saved;
  } catch { /* Session only. */ }
  return 'pro';
}
const api = window.leenflow;
const initial: AppState = {
  templates: [],
  plugins: [],
  providers: [],
  tasks: [],
  workspaces: [
    { id: "default", name: "Personal", createdAt: new Date().toISOString() },
  ],
  projects: [],
  settings: {
    executionMode: "confirm",
    localOnly: false,
    preferredProviderId: "",
    persistHistory: false,
    locale: "zh-CN",
    theme: "default",
    backgroundImage: "",
  },
  version: "0.1.6",
  platform: "win32",
  secureStorageAvailable: false,
};
type Page =
  | "chat"
  | "board"
  | "agents"
  | "history"
  | "models"
  | "discovery"
  | "plugins"
  | 'compare' | 'flow' | 'usage' | 'knowledge' | 'code'
  | "settings";
const themeKey: Record<Theme, MessageKey> = {
  default: "default",
  dark: "dark",
  technology: "technology",
  cute: "cute",
  fresh: "fresh",
  cool: "cool",
  "black-gold": "blackGold",
  "eye-care": "eyeCare",
  custom: "custom",
};
const emptyProvider: ProviderInput = {
  name: "",
  kind: "openai-compatible",
  baseUrl: "",
  model: "",
  apiKey: "",
  enabled: true,
};
function safeError(error: unknown) {
  return error instanceof Error
    ? error.message.replace(
        /^Error invoking remote method '[^']+': (?:Error: )?/,
        "",
      )
    : String(error);
}
export default function App() {
  const [state, setState] = useState(initial);
  const [page, setPage] = useState<Page>("chat");
  const [selected, setSelected] = useState("");
  const [workspace, setWorkspace] = useState("default");
  const [project, setProject] = useState("*");
  const [view, changeView] = useState<View>(initialView);
  const [games, showGames] = useState<'unused'|'open'|'closed'>('unused');
  const [codeDirty, setCodeDirty] = useState(false);
  const [docsDirty, setDocsDirty] = useState(false);
  const [flowDirty, setFlowDirty] = useState(false);
  const [loading, setLoading] = useState(Boolean(api));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const {
    current,
    patch,
    clear, stageNew, hasDrafts,
    key: draftKey,
  } = useDrafts(state, workspace, project, selected);
  const { text: draft, mode, localOnly, preferred } = current;
  const setDraft = (text: string) => patch({ text });
  const setPreferred = (preferred: string) => patch({ preferred });
  const setMode = (mode: ExecutionMode) => patch({ mode });
  const setLocalOnly = (localOnly: boolean) => patch({ localOnly });
  const [library, setLibrary] = useState<string | false>(false);
  const [rename, setRename] = useState(false);
  const [includeReplies, setIncludeReplies] = useState(false);
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [jump, setJump] = useState<{ id: string; round: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [selectedPlugins, setSelectedPlugins] = useState<string[]>([]);
  useEffect(() => {
    setSelectedPlugins([]);
  }, [workspace, project, selected]);
  const [query, setQuery] = useState("");
  const [editor, setEditor] = useState<ProviderInput | null>(null);
  const [scopeEditor, setScopeEditor] = useState<{
    kind: "workspace" | "project";
    id?: string;
    name: string;
    description: string;
  } | null>(null);
  const [items, setItems] = useState<DiscoveryItem[]>([]);
  const [scanning, setScanning] = useState(false);
  const [approval, setApproval] = useState("");
  const [following, setFollowing] = useState(true);
  const [quickSwitch, setQuickSwitch] = useState(false);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k" &&
        !event.altKey &&
        !event.isComposing
      ) {
        if (document.querySelector("dialog[open], [role='dialog']")) return;
        event.preventDefault();
        setQuickSwitch(true);
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const locale = state.settings.locale;
  const d = (key: Parameters<typeof desktopText>[1]) => desktopText(locale,key);
  const release = useRelease(locale);
  const dirty = hasDrafts || codeDirty || docsDirty || flowDirty;
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true; };
    window.addEventListener('beforeunload',warn);
    return () => window.removeEventListener('beforeunload',warn);
  }, [dirty]);
  function canSwitch(nextWorkspace: string, nextProject: string) {
    const changesWorkspace = nextWorkspace !== workspace;
    const changesScope = changesWorkspace || (nextProject === '*' ? '' : nextProject) !== (project === '*' ? '' : project);
    return !(changesScope && (codeDirty || docsDirty || flowDirty)) || window.confirm(d('discard'));
  }
  const t = (key: MessageKey) => translate(locale, key);
  const handleError = (e: unknown) => setError(safeError(e));
  const refresh = async () => {
    if (api) setState(await api.getState());
  };
  const perform = async (action: () => Promise<unknown>, message?: string) => {
    setError("");
    try {
      await action();
      if (message) setNotice(message);
    } catch (e) {
      handleError(e);
    }
  };
  useEffect(() => {
    let active = true;
    if (!api) return;
    void api
      .getState()
      .then((s) => {
        if (active) {
          setState(s);
          setWorkspace(s.workspaces[0].id);
        }
      })
      .catch(handleError)
      .finally(() => setLoading(false));
    const off = api.onTaskUpdated((task) => {
      if (active)
        setState((s) => ({
          ...s,
          tasks: retainTasks([
            task,
            ...s.tasks.filter((item) => item.id !== task.id),
          ]),
        }));
    });
    return () => {
      active = false;
      off();
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dataset.theme = state.settings.theme;
    return () => {};
  }, [locale, state.settings.theme]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (!editor && !scopeEditor) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setEditor(null);
        setScopeEditor(null);
        return;
      }
      if (event.key !== "Tab") return;
      const controls = [
        ...document.querySelectorAll<HTMLElement>(
          ".modal button:not(:disabled), .modal input:not(:disabled), .modal textarea:not(:disabled), .modal select:not(:disabled)",
        ),
      ];
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [Boolean(editor), Boolean(scopeEditor)]);
  const scoped = useMemo(
    () =>
      state.tasks.filter(
        (task) =>
          (task.workspaceId ?? state.workspaces[0].id) === workspace &&
          (project === "*" ||
            (project === "" ? !task.projectId : task.projectId === project)),
      ),
    [state.tasks, state.workspaces, workspace, project],
  );
  const deferred = useDeferredValue(query);
  const matches = useMemo(
    () =>
      page === "history"
        ? historyMatches(scoped, deferred, includeReplies, pinnedOnly)
        : [],
    [page, scoped, deferred, includeReplies, pinnedOnly],
  );
  const l = (key: Parameters<typeof libraryText>[1]) =>
    libraryText(locale, key);
  const focusAfterInsert = useRef(false);
  useEffect(() => {
    if (!focusAfterInsert.current) return;
    focusAfterInsert.current = false;
    const area = textarea.current;
    area?.focus();
    area?.setSelectionRange(draft.length, draft.length);
  }, [draft, library]);
  const insert = (value: string) => {
    const combined = appendPrompt(draft, value);
    if (combined === null) {
      setError(l("full"));
      return;
    }
    focusAfterInsert.current = true;
    setDraft(combined);
    setLibrary(false);
  };
  const organize = async (
    id: string,
    changes: { title?: string; pinned?: boolean },
  ) => {
    await api!.organizeTask(id, changes);
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((item) =>
        item.id === id ? { ...item, ...changes } : item,
      ),
    }));
  };
  const pinButton = (item: AgentTask) => (
    <button
      className={`icon-button ${item.pinned ? "pinned" : ""}`}
      title={l(item.pinned ? "unpin" : "pin")}
      aria-label={l(item.pinned ? "unpin" : "pin")}
      disabled={
        !api || !["completed", "failed", "cancelled"].includes(item.status)
      }
      onClick={() =>
        void perform(() => organize(item.id, { pinned: !item.pinned }))
      }
    >
      {item.pinned ? <PinOff size={16} /> : <Pin size={16} />}
    </button>
  );
  const task = state.tasks.find((item) => item.id === selected);
  const active =
    task && ["ready", "running", "awaiting-approval"].includes(task.status);
  const workspaceData = state.workspaces.find((w) => w.id === workspace);
  const projectData = state.projects.find((p) => p.id === project);
  const projects = state.projects.filter((p) => p.workspaceId === workspace);
  useEffect(() => {
    if (following && scroller.current)
      scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [task, following, page]);
  useEffect(() => {
    if (!jump || jump.id !== selected || page !== "chat") return;
    const target = scroller.current?.querySelectorAll<HTMLElement>(
      ".conversation-round",
    )[jump.round];
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "start" });
    setFollowing(false);
    setJump(null);
  }, [jump, selected, page]);
  useEffect(() => {
    setQuery("");
    setIncludeReplies(false);
    setPinnedOnly(false);
  }, [workspace, project]);
  useEffect(() => {
    setApproval("");
  }, [selected, task?.status]);
  const settings = async (patch: Partial<Settings>) => {
    if (!api) return;
    const next = await api.updateSettings(patch);
    setState((s) => ({ ...s, settings: next }));
  };
  const newChat = () => {
    setSelectedPlugins([]);
    setSelected("");
    setPage("chat");
    setFollowing(true);
    setTimeout(() => textarea.current?.focus(), 0);
  };
  const openTask = (item: AgentTask) => {
    if (!canSwitch(item.workspaceId ?? state.workspaces[0].id, item.projectId ?? '')) return;
    setSelectedPlugins([]);
    setWorkspace(item.workspaceId ?? state.workspaces[0].id);
    setProject(item.projectId ?? "");
    setSelected(item.id);
    setPage("chat");
    setFollowing(true);
  };
  const enabled = state.providers.filter(
    (p) => p.enabled && (!(task?.localOnly || localOnly) || p.local),
  );
  const missingModel = Boolean(
    preferred && !enabled.some((p) => p.id === preferred),
  );
  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!api || busy || active || !draft.trim()) return;
    if (missingModel || !enabled.length) {
      setError(missingModel ? l("missing") : t("noModels"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const input = {
        pluginIds: selectedPlugins,
        prompt: draft.trim(),
        mode,
        localOnly: task?.localOnly || localOnly,
        preferredProviderId: preferred,
        locale,
        workspaceId: task?.workspaceId ?? workspace,
        projectId:
          task?.projectId ??
          (project === "*" ? undefined : project || undefined),
      };
      const next = task
        ? await api.continueTask(task.id, input)
        : await api.createTask(input);
      setState((s) => ({
        ...s,
        tasks: [next, ...s.tasks.filter((item) => item.id !== next.id)],
      }));
      setSelected(next.id);
      setSelectedPlugins([]);
      setPage("chat");
      clear(next.id);
      setFollowing(true);
      await api.startTask(next.id);
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(false);
    }
  };
  const status = (value: string) =>
    t(
      (
        { "awaiting-approval": "awaiting", pending: "ready" } as Record<
          string,
          MessageKey
        >
      )[value] ?? (value as MessageKey),
    );
  const date = (value: string) =>
    new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value));
  const chooseWorkspace = (id: string) => {
    if (!canSwitch(id,'*')) return;
    setWorkspace(id);
    setProject("*");
    setSelected("");
  };
  const chooseProject = (id: string) => {
    if (!canSwitch(workspace,id)) return;
    setProject(id);
    setSelected("");
  };
  const deleteScope = async (
    kind: "workspace" | "project",
    value: Workspace | Project,
  ) => {
    if (
      !api ||
      !window.confirm(
        `${t("confirmDelete")}\n${value.name}\n${t("deleteScope")}\n${txt(locale,'agents')} · ${txt(locale,'memory')} · ${studioText(locale,'clearDocs')} · ${studioText(locale,'knowledge')}${kind === "workspace" && state.templates.some((template) => template.workspaceId === value.id) ? `\n${t("remove")} · ${l("library")} (${state.templates.filter((template) => template.workspaceId === value.id).length})` : ""}`,
      )
    )
      return;
    if (!canSwitch(kind === 'workspace' ? '' : workspace, '*')) return;
    await (kind === "workspace"
      ? api.deleteWorkspace(value.id)
      : api.deleteProject(value.id));
    const next = await api.getState();
    setState(next);
    setSelected("");
    if (kind === "workspace") {
      setWorkspace(next.workspaces[0].id);
      setProject("*");
    } else setProject("*");
    try { forgetScope(kind, value.id); removeLibrary(kind, value.id); } catch { handleError(studioText(locale,'storageError')); }
  };
  const saveScope = async (e: FormEvent) => {
    e.preventDefault();
    if (!scopeEditor || !api) return;
    if (!canSwitch(scopeEditor.kind === 'workspace' ? scopeEditor.id ?? '' : workspace,
      scopeEditor.kind === 'workspace' ? '*' : scopeEditor.id ?? 'new')) return;
    await perform(async () => {
      if (scopeEditor.kind === "workspace") {
        const w = await api.saveWorkspace({
          id: scopeEditor.id,
          name: scopeEditor.name,
        });
        setWorkspace(w.id);
        setProject("*");
      } else {
        const p = await api.saveProject({
          id: scopeEditor.id,
          workspaceId: workspace,
          name: scopeEditor.name,
          description: scopeEditor.description,
        });
        setProject(p.id);
      }
      await refresh();
      setSelected("");
      setScopeEditor(null);
    }, t("saved"));
  };
  const deleteTask = (item: AgentTask) =>
    void perform(async () => {
      if (!api) return;
      if (["ready", "running", "awaiting-approval"].includes(item.status))
        throw new Error(t("activeDelete"));
      if (!window.confirm(t("confirmDelete"))) return;
      await api.deleteTask(item.id);
      if (selected === item.id) setSelected("");
      await refresh();
    });
  const currentStep = task?.toolCalls?.some(
    (call) => call.status === "awaiting-approval",
  )
    ? undefined
    : task?.steps.find((s) => s.status === "awaiting-approval");
  const rounds = task
    ? [
        ...(task.turns ?? []),
        {
          id: task.id,
          prompt: task.prompt,
          steps: task.steps,
          toolCalls: task.toolCalls,
          status: task.status,
          createdAt: task.updatedAt,
        },
      ]
    : [];
  const label = (id:Page) => {
    if(id==='agents') return txt(locale,'agents');
    if(id==='board') return workbenchText(locale,'board');
    if(id==='plugins') return pluginText(locale,'plugins');
    if(id==='compare'||id==='knowledge'||id==='flow'||id==='code'||id==='usage') return studioText(locale,id);
    return t(id);
  };
  const onDraft=(text:string)=>{
    if(text.length>promptLimit){setError(l('full')); return;}
    if(!stageNew(text)){setError(studioText(locale,'occupied'));return;}
    setError(''); newChat();
  };
  const studio={locale,workspaceId:workspace,projectId:project==='*'?undefined:project||undefined,
    tasks:scoped,providers:state.providers,plugins:state.plugins,localOnly:state.settings.localOnly,
    onError:handleError,onOpen:openTask,onModels:()=>setPage('models'),onNotice:setNotice};
  const scopeKey=JSON.stringify([workspace,project==='*'?'':project]);
  const isStudio=page==='compare'||page==='flow'||page==='knowledge'||page==='code'||page==='usage';
  const background =
    state.settings.theme === "custom" && state.settings.backgroundImage
      ? {
          backgroundImage: `linear-gradient(var(--image-overlay), var(--image-overlay)),url("${state.settings.backgroundImage}")`,
        }
      : undefined;
  return (
    <div className="lf-app" style={background}>
      <aside className="lf-sidebar">
        <a
          className="lf-brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            newChat();
          }}
        >
          <span>
            <Layers3 size={25} />
          </span>
          <div>
            <strong>
              灵流 <em>LeenFlow</em>
            </strong>
            <small>{t("subtitle")}</small>
          </div>
        </a>
        <button className="primary new-conversation" onClick={newChat}>
          <Plus size={18} />
          {t("newChat")}
        </button>
        <button
          type="button"
          className="quick-switch-trigger"
          onClick={() => setQuickSwitch(true)}
        >
          <Search size={16} />
          {workbenchText(locale, "quickOpen")}
          <kbd>Ctrl K</kbd>
        </button>
        <div className="scope-label">
          <label htmlFor="workspace-select">{t("workspace")}</label>
          <button
            className="icon-button"
            aria-label={t("createWorkspace")}
            disabled={!api}
            onClick={() =>
              setScopeEditor({ kind: "workspace", name: "", description: "" })
            }
          >
            <Plus size={15} />
          </button>
        </div>
        <div className="scope-select">
          <select
            id="workspace-select"
            value={workspace}
            onChange={(e) => chooseWorkspace(e.target.value)}
          >
            {state.workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <button
            className="icon-button"
            aria-label={`${t("rename")} ${t("workspace")}`}
            disabled={!api}
            onClick={() =>
              setScopeEditor({
                kind: "workspace",
                id: workspace,
                name: workspaceData?.name ?? "",
                description: "",
              })
            }
          >
            <Pencil size={14} />
          </button>
          <button
            className="icon-button"
            aria-label={`${t("remove")} ${t("workspace")}`}
            disabled={!api || state.workspaces.length <= 1}
            onClick={() =>
              void perform(() => deleteScope("workspace", workspaceData!))
            }
          >
            <Trash2 size={14} />
          </button>
        </div>
        <div className="scope-label">
          <span>{t("project")}</span>
          <button
            className="icon-button"
            aria-label={t("createProject")}
            disabled={!api}
            onClick={() =>
              setScopeEditor({ kind: "project", name: "", description: "" })
            }
          >
            <FolderPlus size={15} />
          </button>
        </div>
        <button
          className={`project-item ${project === "*" ? "selected" : ""}`}
          onClick={() => chooseProject("*")}
        >
          <Layers3 size={15} />
          {t("allProjects")}
        </button>
        <button
          className={`project-item ${project === "" ? "selected" : ""}`}
          onClick={() => chooseProject("")}
        >
          <MessageSquare size={15} />
          {t("unassigned")}
        </button>
        <div className="project-list">
          {projects.map((p) => (
            <div
              className={`project-row ${project === p.id ? "selected" : ""}`}
              key={p.id}
            >
              <button onClick={() => chooseProject(p.id)}>
                <Folder size={15} />
                <span>{p.name}</span>
              </button>
              <button
                className="icon-button"
                aria-label={`${t("rename")} ${p.name}`}
                onClick={() =>
                  setScopeEditor({
                    kind: "project",
                    id: p.id,
                    name: p.name,
                    description: p.description,
                  })
                }
              >
                <Pencil size={13} />
              </button>
              <button
                className="icon-button"
                aria-label={`${t("remove")} ${p.name}`}
                onClick={() => void perform(() => deleteScope("project", p))}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
        <nav aria-label={t("workspace")}>
          {(
            [
              { id: "chat", icon: MessageSquare },
              { id: "agents", icon: Bot },
              { id: "board", icon: Columns3 },
              { id: 'compare',icon:Columns2 },
              { id: 'knowledge',icon:Files },
              { id: 'flow',icon:Workflow },
              { id: 'code',icon:FolderCode },
              { id: 'usage',icon:ChartColumn },
              { id: "history", icon: History },
              { id: "models", icon: Network },
              { id: "discovery", icon: Compass },
              { id: "plugins", icon: Puzzle },
            ] as const
          ).filter(({id}) => view === 'pro' || id === 'agents' || (view === 'everyday'
            ? ['chat','history','knowledge','models','discovery','usage']
            : ['code','chat','history','knowledge','models','plugins','compare','flow']).includes(id))
            .map(({ id, icon: Icon }) => (
            <button
              key={id} title={label(id)} aria-label={label(id)} aria-current={page===id?'page':undefined} data-page={id}
              className={page === id ? "selected" : ""}
              onClick={() => {
                setPage(id);setError('');
                if (id !== "chat") setSelectedPlugins([]);
              }}
            >
              <Icon size={16} /><span>{label(id)}</span>
            </button>
          ))}
        </nav>
        <div className="scope-label">
          <span>{t("history")}</span>
          <small>{scoped.length}</small>
        </div>
        <div className="recent-conversations">
          {scoped
            .slice()
            .sort(byPin)
            .slice(0, 6)
            .map((item) => (
              <button
                key={item.id}
                className={selected === item.id ? "selected" : ""}
                onClick={() => openTask(item)}
              >
                {item.pinned ? <Pin size={14} /> : <MessageSquare size={14} />}
                <span>{item.title}</span>
                {item.status === "running" && <i className="live-dot" />}
              </button>
            ))}
          {!scoped.length && <p>{t("noHistory")}</p>}
        </div>
        <footer>
          <button
            className={page === "settings" ? "selected" : ""}
            onClick={() => setPage("settings")}
          >
            <Settings2 size={18} />
            {t("settings")}
            <small>v{state.version}</small>
          </button>
          <div>
            <ShieldCheck size={14} />
            <span>{t("developer")}</span>
          </div>
        </footer>
      </aside>
      <main className="lf-main">
        <header className="lf-topbar">
          <div>
            <span>{workspaceData?.name}</span>
            <ChevronRight size={14} />
            <strong>
              {projectData?.name ?? label(page)}
            </strong>
          </div>
          <div className="view-picker" role="group" aria-label={d('view')}>
            {(['everyday','pro','develop'] as const).map(v => (
              <button key={v} data-view={v} aria-pressed={view === v} onClick={() => {
                changeView(v);
                setPage(v === 'develop' ? 'code' : 'chat');
                setError(''); setSelectedPlugins([]);
                try { localStorage.setItem('lf.view',v); } catch { /* Session only. */ }
              }}>{d(v)}</button>
            ))}
          </div>
          <button className="game-trigger" onClick={() => showGames('open')} aria-haspopup="dialog">
            <Gamepad2 size={17}/>{leisureText(locale,'leisure')}
          </button>
          <select
            aria-label={t("language")}
            value={locale}
            disabled={!api}
            onChange={(e) =>
              void perform(() => settings({ locale: e.target.value as Locale }))
            }
          >
            {LOCALES.map((l) => (
              <option value={l} key={l}>
                {languageNames[l]}
              </option>
            ))}
          </select>
        </header>
        {page!=='settings' && release.prompt && <div className="banner">{release.prompt}</div>}
        {!api && <div className="banner">{t("preview")}</div>}
        {error && (
          <div className="banner error" role="alert">
            <span>{error}</span>
            <button
              className="icon-button"
              aria-label={t("close")}
              onClick={() => setError("")}
            >
              <X size={16} />
            </button>
          </div>
        )}
        {notice && (
          <div className="toast" role="status">
            <Check size={16} />
            {notice}
          </div>
        )}
        {loading ? (
          <div className="loading">
            <LoaderCircle className="spin" />
            {t("loading")}
          </div>
        ) : (
          <>
            {page === "chat" && (
              <div className="chat-page">
                {task ? (
                  <>
                    <div className="conversation-heading">
                      <div>
                        <small>
                          {t("task")} · {t("round")} {rounds.length}
                        </small>
                        <h1>{task.title}</h1>
                      </div>
                      <span className={`status ${task.status}`}>
                        {status(task.status)}
                      </span>
                      {pinButton(task)}
                      <button
                        className="icon-button"
                        title={t("rename")}
                        aria-label={t("rename")}
                        disabled={active}
                        onClick={() => setRename(true)}
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        className="icon-button"
                        title={l("export")}
                        aria-label={l("export")}
                        disabled={active || !api}
                        onClick={() =>
                          void perform(async () => {
                            if (
                              await api!.exportArtifact(
                                transcript(task, locale),
                              )
                            )
                              setNotice(t("exported"));
                          })
                        }
                      >
                        <Download size={16} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label={t("deleteConversation")}
                        disabled={active}
                        onClick={() => deleteTask(task)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <div
                      className="conversation-scroll"
                      ref={scroller}
                      onScroll={() => {
                        const el = scroller.current;
                        if (el)
                          setFollowing(
                            el.scrollHeight - el.scrollTop - el.clientHeight <
                              90,
                          );
                      }}
                    >
                      {rounds.map((round, index) => (
                        <section
                          className="conversation-round"
                          key={round.id}
                          tabIndex={-1}
                          aria-label={`${t("round")} ${index + 1}`}
                        >
                          <div className="user-message">
                            <span className="message-avatar">
                              {t("you").slice(0, 1)}
                            </span>
                            <div>
                              <div className="message-label">
                                {t("you")}
                                <small>
                                  {t("round")} {index + 1}
                                </small>
                                <button
                                  className="icon-button"
                                  aria-label={`${l("reuse")} ${index + 1}`}
                                  title={l("reuse")}
                                  disabled={busy || active}
                                  onClick={() => insert(round.prompt)}
                                >
                                  <Redo2 size={14} />
                                </button>
                              </div>
                              <p>{round.prompt}</p>
                            </div>
                          </div>
                          <div className="assistant-message">
                            <span className="message-avatar assistant">
                              <Bot size={19} />
                            </span>
                            <div>
                              <div className="message-label">
                                {t("assistant")}
                                <small>{date(round.createdAt)}</small>
                              </div>
                              {round.steps
                                .filter((s) => s.output && (!task.team || index!==rounds.length-1 || s.kind==='summary'))
                                .map((step) => (
                                  <div key={step.id} className="step-response">
                                    <div className="response-meta">
                                      {step.agent && `${step.agent} · `}{step.providerName} · {step.model}
                                      <button
                                        type="button"
                                        className="icon-button"
                                        aria-label={t("copy")}
                                        onClick={() =>
                                          void copyText(step.output)
                                            .then(() => setNotice(t("copied")))
                                            .catch(handleError)
                                        }
                                      >
                                        <Copy size={13} />
                                      </button>
                                      {round.steps.length > 1 && (
                                        <span>{step.title}</span>
                                      )}
                                    </div>
                                    <MessageOutput
                                      text={step.output}
                                      locale={locale}
                                      onNotice={setNotice}
                                      onError={handleError}
                                    />
                                  </div>
                                ))}
                              {!round.steps.some((s) => s.output) && (
                                <p className="muted">
                                  {index === rounds.length - 1 &&
                                  task.status === "running"
                                    ? t("generating")
                                    : t("noOutput")}
                                </p>
                              )}
                              <ToolCalls
                                calls={round.toolCalls ?? []}
                                locale={locale}
                                onApprove={
                                  index === rounds.length - 1 && api
                                    ? (callId) => {
                                        void perform(() =>
                                          api.approveTool(task.id, callId),
                                        );
                                      }
                                    : undefined
                                }
                                onCancel={
                                  index === rounds.length - 1 && active && api
                                    ? () => {
                                        void perform(() =>
                                          api.cancelTask(task.id),
                                        );
                                      }
                                    : undefined
                                }
                              />
                              {index === rounds.length - 1 && task.error && (
                                <div className="inline-error">{task.error}</div>
                              )}
                            </div>
                          </div>
                        </section>
                      ))}
                      {task.team && <ExecutionGraph key={task.id} task={task} locale={locale} status={status} onOpen={openTask} onError={handleError}/>}
                      {!task.team && task.steps.length > 0 && (
                        <details className="execution-details">
                          <summary>
                            {t("steps")}
                            <span>{t("stepHint")}</span>
                          </summary>
                          {task.steps.map((step) => (
                            <div className="step-plan" key={step.id}>
                              <div>
                                <strong>{step.title}</strong>
                                <span className="status">
                                  {status(step.status)}
                                </span>
                              </div>
                              <p>{step.reason}</p>
                              <small>
                                {step.providerName} · {step.model} ·{" "}
                                {step.local ? t("local") : t("cloud")}
                              </small>
                            </div>
                          ))}
                        </details>
                      )}
                      {currentStep && (
                        <section className="approval-card">
                          <ShieldCheck size={21} />
                          <div>
                            <h3>{t("awaiting")}</h3>
                            {task.team && <><strong>{currentStep.agent} · {currentStep.title}</strong><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{currentStep.instruction}</pre></>}
                            <p>{t("approvalHint")}</p>
                            <label>
                              {t("recipient")}
                              <select
                                value={approval || currentStep.providerId}
                                onChange={(e) => setApproval(e.target.value)}
                              >
                                {state.providers
                                  .filter(
                                    (p) =>
                                      p.enabled && (!task.localOnly || p.local),
                                  )
                                  .map((p) => (
                                    <option value={p.id} key={p.id}>
                                      {p.name} · {p.model}
                                    </option>
                                  ))}
                              </select>
                            </label>
                            <p className="muted">{t("changeRecipient")}</p>
                            <button
                              className="primary"
                              disabled={!api || busy}
                              onClick={() =>
                                void perform(async () => {
                                  setBusy(true);
                                  try {
                                    await api!.approveStep(
                                      task.id,
                                      approval || undefined,
                                    );
                                  } finally {
                                    setBusy(false);
                                  }
                                })
                              }
                            >
                              {t("approve")}
                            </button>
                          </div>
                        </section>
                      )}
                    </div>
                    {!following && (
                      <button
                        className="go-bottom"
                        onClick={() => setFollowing(true)}
                      >
                        <ArrowDown size={15} />
                        {t("goBottom")}
                      </button>
                    )}
                  </>
                ) : (
                  <div className="welcome">
                    <div className="welcome-symbol">
                      <Layers3 size={33} />
                    </div>
                    <h1>{t("welcome")}</h1>
                    <p>{t("welcomeText")}</p>
                    <div className="suggestions">
                      {(
                        [
                          ["writing", PenLine],
                          ["coding", Code2],
                          ["analysis", Scale],
                          ["notes", ClipboardList],
                          ["review", Braces],
                          ["translate", Languages],
                        ] as const
                      ).map(([key, Icon]) => {
                        const fill =
                          key === "notes" ||
                          key === "review" ||
                          key === "translate";
                        return (
                          <button
                            key={key}
                            disabled={busy || !api}
                            onClick={() =>
                              fill
                                ? setLibrary(key)
                                : insert(t(`${key}Prompt` as MessageKey))
                            }
                          >
                            <Icon size={18} />
                            <strong>{fill ? l(key) : t(key)}</strong>
                            <ArrowUp size={15} />
                          </button>
                        );
                      })}
                    </div>
                    {api && !state.providers.length ? <div className="setup-actions">
                      <button onClick={()=>setPage('models')}><Network size={15}/>{d('setup')}</button>
                      <button onClick={()=>setPage('discovery')}><Compass size={15}/>{d('local')}</button>
                    </div> : <p className="small-note">{t("projectHint")}</p>}
                  </div>
                )}
                <form className="composer" onSubmit={(e) => void send(e)}>
                  <PluginPicker
                    plugins={state.plugins}
                    selected={selectedPlugins}
                    onChange={setSelectedPlugins}
                    locale={locale}
                    disabled={!api || busy || Boolean(active)}
                    localOnly={task?.localOnly || localOnly}
                  />
                  <div className="draft-strip">
                    <button
                      type="button"
                      disabled={!api || busy || active}
                      onClick={() => setLibrary("")}
                    >
                      <BookOpen size={15} />
                      {l("library")}
                    </button>
                    {draft && (
                      <>
                        <span>
                          {l("draft")} · {draft.length} / {promptLimit}
                        </span>
                        <button
                          type="button"
                          className="icon-button"
                          disabled={busy || active}
                          aria-label={l("clear")}
                          title={l("clear")}
                          onClick={() => {
                            if (window.confirm(`${l("clear")}?`)) clear();
                          }}
                        >
                          <X size={14} />
                        </button>
                      </>
                    )}
                  </div>
                  <label className="sr-only" htmlFor="prompt">
                    {t("prompt")}
                  </label>
                  <textarea
                    ref={textarea}
                    id="prompt"
                    value={draft}
                    key={draftKey}
                    maxLength={promptLimit}
                    placeholder={task ? t("followUp") : t("placeholder")}
                    disabled={!api || busy || Boolean(active)}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        void send();
                      }
                    }}
                  />
                  <div className="composer-controls">
                    <select
                      aria-label={t("model")}
                      value={preferred}
                      disabled={Boolean(active)}
                      onChange={(e) => setPreferred(e.target.value)}
                    >
                      {missingModel && (
                        <option value={preferred} disabled>
                          {l("missing")}
                        </option>
                      )}
                      <option value="">{t("recommend")}</option>
                      {enabled.map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.name} · {p.model}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={t("confirm")}
                      value={mode}
                      disabled={Boolean(active)}
                      onChange={(e) => setMode(e.target.value as ExecutionMode)}
                    >
                      <option value="confirm">{t("confirm")}</option>
                      <option value="auto">{t("auto")}</option>
                    </select>
                    <label className="check-label">
                      <input
                        type="checkbox"
                        checked={task?.localOnly || localOnly}
                        disabled={Boolean(active) || task?.localOnly}
                        onChange={(e) => {
                          setLocalOnly(e.target.checked);
                          setPreferred("");
                        }}
                      />
                      {t("localOnly")}
                    </label>
                    {active ? (
                      <button
                        type="button"
                        className="stop-button"
                        onClick={() =>
                          void perform(() => api!.cancelTask(task.id))
                        }
                      >
                        <Square size={14} />
                        {t("stop")}
                      </button>
                    ) : (
                      <button
                        className="primary send-button"
                        type="submit"
                        disabled={
                          !api ||
                          !draft.trim() ||
                          busy ||
                          !enabled.length ||
                          missingModel
                        }
                        aria-label={t("send")}
                      >
                        {busy ? (
                          <LoaderCircle size={17} className="spin" />
                        ) : (
                          <ArrowUp size={18} />
                        )}
                        <span>{t("send")}</span>
                      </button>
                    )}
                  </div>
                  <small className="composer-hint">{t("keyboardHint")}</small>
                </form>
                <p className="context-notice">
                  {!state.providers.some((p) => p.enabled)
                    ? t("noModels")
                    : t("contextNotice")}
                </p>
              </div>
            )}
            {page==='agents' && <div className="studio-host"><AgentCenter key={scopeKey} {...studio}/></div>}
            <div hidden={!isStudio} className="studio-host">
              <div hidden={page!=='compare'}><ComparePage key={scopeKey} {...studio}/></div>
              <div hidden={page!=='flow'}><WorkflowPage key={scopeKey} {...studio} onDirtyChange={setFlowDirty}/></div>
              <div hidden={page!=='knowledge'}><KnowledgePage key={scopeKey} {...studio} onDirtyChange={setDocsDirty} onDraft={onDraft}/></div>
              <div hidden={page!=='code'}><CodeWorkspace key={JSON.stringify([workspace,project==='*'?'':project])} {...studio} onDirtyChange={setCodeDirty} onDraft={onDraft}/></div>
              {page==='usage'&&<UsagePage routing={<RoutingPanel key={scopeKey} studio={studio} policy={state.settings.policy} save={policy=>settings({policy})}/>} tasks={scoped} locale={locale} onChanged={refresh} onError={handleError}/>}
            </div>
            {page === "plugins" && (
              <PluginsPage
                plugins={state.plugins}
                locale={locale}
                api={api}
                onChanged={refresh}
                onError={handleError}
              />
            )}
            {page === "board" && (
              <TaskBoard
                tasks={scoped}
                providers={state.providers}
                locale={locale}
                onOpen={openTask}
                onCancel={(item) =>
                  void perform(() => api!.cancelTask(item.id))
                }
                onNew={newChat}
              />
            )}
            {page === "history" && (
              <div className="page-content">
                <div className="page-title">
                  <div>
                    <h1>{t("history")}</h1>
                    <p>{t("historyHint")}</p>
                  </div>
                  <button className="primary" onClick={newChat}>
                    <Plus size={17} />
                    {t("newChat")}
                  </button>
                </div>
                <div className="search-field">
                  <Search size={17} />
                  <input
                    aria-label={t("search")}
                    placeholder={t("search")}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                <div className="history-filters">
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={pinnedOnly}
                      onChange={(e) => setPinnedOnly(e.target.checked)}
                    />
                    {l("pinned")}
                  </label>
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={includeReplies}
                      onChange={(e) => setIncludeReplies(e.target.checked)}
                    />
                    {l("replies")}
                  </label>
                  <small>
                    {matches.length} / {scoped.length}
                  </small>
                </div>
                <div className="history-list" aria-busy={deferred !== query}>
                  {matches.map(({ task: item, preview, round }) => (
                    <article key={item.id}>
                      <button
                        onClick={() => {
                          openTask(item);
                          if (round !== undefined)
                            setJump({ id: item.id, round });
                        }}
                      >
                        <MessageSquare size={20} />
                        <div>
                          <h3>{item.title}</h3>
                          <p>
                            {round !== undefined &&
                              `${t("round")} ${round + 1} · `}
                            {preview}
                          </p>
                          <small>
                            {date(item.updatedAt)} ·{" "}
                            {(item.turns?.length ?? 0) + 1} {t("round")}
                          </small>
                        </div>
                        <span className={`status ${item.status}`}>
                          {status(item.status)}
                        </span>
                      </button>
                      {pinButton(item)}
                      <button
                        className="icon-button"
                        aria-label={`${t("remove")} ${item.title}`}
                        onClick={() => deleteTask(item)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </article>
                  ))}
                  {!matches.length && (
                    <div className="empty-state">
                      <History size={32} />
                      <p>
                        {scoped.length
                          ? workbenchText(locale, "noResults")
                          : t("noHistory")}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
            {page === "models" && (
              <div className="page-content">
                <div className="page-title">
                  <div>
                    <h1>{t("models")}</h1>
                    <p>{t("stepHint")}</p>
                  </div>
                  <button
                    className="primary"
                    disabled={!api}
                    onClick={() => setEditor({ ...emptyProvider })}
                  >
                    <Plus size={17} />
                    {t("addConnection")}
                  </button>
                </div>
                <div className="provider-presets">
                  {[
                    ...[
                      ['Ollama','http://127.0.0.1:11434/v1'],
                      ['LM Studio','http://127.0.0.1:1234/v1'],
                      ['OpenRouter','https://openrouter.ai/api/v1'],
                      ['Kimi','https://api.moonshot.cn/v1'],
                      ['通义千问','https://dashscope.aliyuncs.com/compatible-mode/v1'],
                      ['Mistral','https://api.mistral.ai/v1'],
                      ['xAI','https://api.x.ai/v1'],
                      ['硅基流动','https://api.siliconflow.cn/v1'],
                    ].map(([name,baseUrl]) => ({name,baseUrl,kind:'openai-compatible',model:''})),
                    {
                      name: "OpenAI",
                      kind: "openai-compatible",
                      baseUrl: "https://api.openai.com/v1",
                      model: "gpt-4.1",
                    },
                    {
                      name: "Anthropic",
                      kind: "anthropic",
                      baseUrl: "https://api.anthropic.com",
                      model: "",
                    },
                    {
                      name: "Google Gemini",
                      kind: "gemini",
                      baseUrl:
                        "https://generativelanguage.googleapis.com/v1beta",
                      model: "",
                    },
                    {
                      name: "DeepSeek",
                      kind: "openai-compatible",
                      baseUrl: "https://api.deepseek.com/v1",
                      model: "deepseek-chat",
                    },
                  ].map((p) => (
                    <button
                      key={p.name}
                      disabled={!api}
                      onClick={() =>
                        setEditor({
                          ...emptyProvider,
                          ...p,
                          kind: p.kind as ProviderInput["kind"],
                        })
                      }
                    >
                      <Plus size={15} />
                      {p.name}
                    </button>
                  ))}
                </div>
                <div className="provider-grid">
                  {state.providers.map((p) => (
                    <article className="provider-card" key={p.id}>
                      <div className="provider-top">
                        <span className="model-symbol">
                          <Network size={21} />
                        </span>
                        <span
                          className={`status ${p.enabled ? "completed" : "cancelled"}`}
                        >
                          {p.local ? t("local") : t("cloud")}
                        </span>
                      </div>
                      <h3>{p.name}</h3>
                      <p>{p.model}</p>
                      <code>{p.baseUrl}</code>
                      <div className="provider-meta">
                        {p.hasApiKey ? t("savedKey") : t("noKey")} ·{" "}
                        {p.enabled ? t("enabled") : t("unavailable")}
                      </div>
                      <div className="card-actions">
                        <button
                          onClick={() =>
                            void perform(async () => {
                              const result = await api!.testProvider(p.id);
                              setNotice(result.message);
                            })
                          }
                        >
                          {t("test")}
                        </button>
                        <button onClick={() => setEditor({ ...p, apiKey: "" })}>
                          {t("edit")}
                        </button>
                        <button
                          className="icon-button"
                          aria-label={`${t("remove")} ${p.name}`}
                          onClick={() =>
                            void perform(async () => {
                              if (window.confirm(t("confirmDelete"))) {
                                await api!.deleteProvider(p.id);
                                await refresh();
                              }
                            })
                          }
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
                {!state.providers.length && (
                  <div className="empty-state">
                    <Network size={32} />
                    <p>{t("noConnections")}</p>
                  </div>
                )}
              </div>
            )}
            {page === "discovery" && (
              <div className="page-content">
                <div className="page-title">
                  <div>
                    <h1>{t("discovery")}</h1>
                    <p>{t("scanHint")}</p>
                  </div>
                  <button
                    className="primary"
                    disabled={!api || scanning}
                    onClick={() =>
                      void perform(async () => {
                        setScanning(true);
                        try {
                          setItems(await api!.discover());
                        } finally {
                          setScanning(false);
                        }
                      })
                    }
                  >
                    {scanning ? (
                      <LoaderCircle size={17} className="spin" />
                    ) : (
                      <Compass size={17} />
                    )}{" "}
                    {t("scan")}
                  </button>
                </div>
                <div className="discovery-list">
                  {items.map((item) => (
                    <article key={item.id}>
                      <div>
                        <h3>{item.name}</h3>
                        <span
                          className={`status ${item.status === "connected" ? "completed" : ""}`}
                        >
                          {t(item.status)}
                        </span>
                      </div>
                      <p>{item.detail}</p>
                      {item.models.map((model) => (
                        <div className="discovered-model" key={model}>
                          <code>{model}</code>
                          <button
                            onClick={() =>
                              setEditor({
                                ...emptyProvider,
                                name: `${item.name} · ${model}`,
                                baseUrl: item.baseUrl ?? "",
                                model,
                              })
                            }
                          >
                            <Plus size={14} />
                            {t("importModel")}
                          </button>
                        </div>
                      ))}
                    </article>
                  ))}
                </div>
              </div>
            )}
            {page === "settings" && (
              <div className="page-content settings-page">
                <div className="page-title">
                  <div>
                    <h1>{t("settings")}</h1>
                    <p>
                      {t("developer")} · v{state.version}
                    </p>
                  </div>
                </div>
                {release.section}
                <section className="settings-section">
                  <h2>
                    <Globe2 size={19} />
                    {t("language")}
                  </h2>
                  <p>{t("languageHint")}</p>
                  <select
                    aria-label={`${t("settings")} ${t("language")}`}
                    disabled={!api}
                    value={locale}
                    onChange={(e) =>
                      void perform(() =>
                        settings({ locale: e.target.value as Locale }),
                      )
                    }
                  >
                    {LOCALES.map((l) => (
                      <option key={l} value={l}>
                        {languageNames[l]}
                      </option>
                    ))}
                  </select>
                </section>
                <section className="settings-section">
                  <h2>{t("appearance")}</h2>
                  <div className="theme-grid">
                    {THEMES.map((theme) => (
                      <button
                        key={theme}
                        className={`theme-choice ${state.settings.theme === theme ? "selected" : ""}`}
                        aria-pressed={state.settings.theme === theme}
                        disabled={!api}
                        onClick={() => void perform(() => settings({ theme }))}
                      >
                        <span className={`theme-swatch swatch-${theme}`}>
                          <i />
                          <i />
                          <i />
                        </span>
                        <span>
                          {t(themeKey[theme])}
                          {state.settings.theme === theme && (
                            <Check size={14} />
                          )}
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="image-settings">
                    <p>{t("imageHint")}</p>
                    <button
                      disabled={!api}
                      onClick={() =>
                        void perform(async () => {
                          const image = await api!.chooseBackground();
                          if (image)
                            await settings({
                              backgroundImage: image,
                              theme: "custom",
                            });
                        })
                      }
                    >
                      {t("chooseImage")}
                    </button>
                    {state.settings.backgroundImage && (
                      <button
                        onClick={() =>
                          void perform(() =>
                            settings({ backgroundImage: "", theme: "default" }),
                          )
                        }
                      >
                        {t("clearImage")}
                      </button>
                    )}
                  </div>
                </section>
                <section className="settings-section">
                  <h2>
                    <ShieldCheck size={19} />
                    {t("privacy")}
                  </h2>
                  <label className="setting-toggle">
                    <div>
                      <strong>{t("persist")}</strong>
                      <p>{t("persistHint")}</p>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!api}
                      checked={state.settings.persistHistory}
                      onChange={(e) =>
                        void perform(() =>
                          settings({ persistHistory: e.target.checked }),
                        )
                      }
                    />
                  </label>
                  <label className="setting-toggle">
                    <div>
                      <strong>{t("localOnly")}</strong>
                      <p>{t("contextNotice")}</p>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!api}
                      checked={state.settings.localOnly}
                      onChange={(e) =>
                        void perform(async () => {
                          await settings({ localOnly: e.target.checked });
                          setLocalOnly(e.target.checked);
                          setPreferred("");
                        })
                      }
                    />
                  </label>
                  <label className="settings-select">
                    <span>{t("confirm")}</span>
                    <select
                      value={state.settings.executionMode}
                      disabled={!api}
                      onChange={(e) =>
                        void perform(async () => {
                          const executionMode = e.target.value as ExecutionMode;
                          await settings({ executionMode });
                          setMode(executionMode);
                        })
                      }
                    >
                      <option value="confirm">{t("confirm")}</option>
                      <option value="auto">{t("auto")}</option>
                    </select>
                  </label>
                  <label className="settings-select">
                    <span>{t("model")}</span>
                    <select
                      disabled={!api}
                      value={state.settings.preferredProviderId}
                      onChange={(e) =>
                        void perform(async () => {
                          await settings({
                            preferredProviderId: e.target.value,
                          });
                          setPreferred(e.target.value);
                        })
                      }
                    >
                      <option value="">{t("recommend")}</option>
                      {state.providers.map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.name} · {p.model}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p>
                    {state.secureStorageAvailable ? t("secure") : t("insecure")}
                  </p>
                </section>
                <section className="settings-section safety-note">
                  <ShieldCheck size={21} />
                  <div>
                    <h3>{t("notice")}</h3>
                    <p>{t("security")}</p>
                    <p>{t("contextLimit")}</p>
                    <button
                      disabled={!api}
                      onClick={() =>
                        void perform(() =>
                          api!.openExternal(
                            "https://github.com/LiGWen/leenflow",
                          ),
                        )
                      }
                    >
                      {t("website")}
                    </button>
                  </div>
                </section>
              </div>
            )}
          </>
        )}
      </main>
      {games !== 'unused' && <Suspense fallback={null}>
        <Arcade open={games==='open'} locale={locale} onClose={()=>showGames('closed')} />
      </Suspense>}
      {editor && (
        <div className="modal-backdrop">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="provider-title"
          >
            <header>
              <h2 id="provider-title">
                {t(editor.id ? "edit" : "addConnection")}
              </h2>
              <button
                className="icon-button"
                aria-label={t("close")}
                onClick={() => setEditor(null)}
              >
                <X size={18} />
              </button>
            </header>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void perform(async () => {
                  await api!.saveProvider(editor);
                  await refresh();
                  setEditor(null);
                }, t("saved"));
              }}
            >
              <label>
                {locale === "zh-CN" ? "连接名称" : t("name")}
                <input
                  autoFocus
                  required
                  maxLength={80}
                  value={editor.name}
                  onChange={(e) =>
                    setEditor({ ...editor, name: e.target.value })
                  }
                />
              </label>
              <label>
                {t("kind")}
                <select
                  value={editor.kind}
                  onChange={(e) =>
                    setEditor({
                      ...editor,
                      kind: e.target.value as ProviderInput["kind"],
                    })
                  }
                >
                  <option value="openai-compatible">OpenAI compatible</option>
                  <option value="anthropic">Anthropic Messages</option>
                  <option value="gemini">Gemini GenerateContent</option>
                </select>
              </label>
              <label>
                {t("baseUrl")}
                <input
                  required
                  type="url"
                  value={editor.baseUrl}
                  placeholder="https://api.example.com/v1"
                  onChange={(e) =>
                    setEditor({ ...editor, baseUrl: e.target.value })
                  }
                />
              </label>
              <label>
                {t("model")}
                <input
                  required
                  maxLength={200}
                  value={editor.model}
                  onChange={(e) =>
                    setEditor({ ...editor, model: e.target.value })
                  }
                />
              </label>
              <label>
                {t("apiKey")}
                <input
                  type="password"
                  autoComplete="off"
                  value={editor.apiKey ?? ""}
                  onChange={(e) =>
                    setEditor({ ...editor, apiKey: e.target.value })
                  }
                />
                <small>{t("keyHint")}</small>
              </label>
              {editor.id && (
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={editor.clearApiKey ?? false}
                    onChange={(e) =>
                      setEditor({ ...editor, clearApiKey: e.target.checked })
                    }
                  />
                  {t("clearKey")}
                </label>
              )}
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={editor.enabled}
                  onChange={(e) =>
                    setEditor({ ...editor, enabled: e.target.checked })
                  }
                />
                {t("enabled")}
              </label>
              <div className="modal-actions">
                <button type="button" onClick={() => setEditor(null)}>
                  {t("cancel")}
                </button>
                <button className="primary" type="submit">
                  {locale === "zh-CN" ? "保存连接" : t("save")}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {scopeEditor && (
        <div className="modal-backdrop">
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="scope-title"
          >
            <header>
              <h2 id="scope-title">
                {t(
                  scopeEditor.id
                    ? "rename"
                    : scopeEditor.kind === "workspace"
                      ? "createWorkspace"
                      : "createProject",
                )}
              </h2>
              <button
                className="icon-button"
                aria-label={t("close")}
                onClick={() => setScopeEditor(null)}
              >
                <X size={18} />
              </button>
            </header>
            <form onSubmit={(e) => void saveScope(e)}>
              <label>
                {t("name")}
                <input
                  required
                  autoFocus
                  maxLength={80}
                  value={scopeEditor.name}
                  onChange={(e) =>
                    setScopeEditor({ ...scopeEditor, name: e.target.value })
                  }
                />
              </label>
              {scopeEditor.kind === "project" && (
                <label>
                  {t("description")}
                  <textarea
                    maxLength={2000}
                    value={scopeEditor.description}
                    onChange={(e) =>
                      setScopeEditor({
                        ...scopeEditor,
                        description: e.target.value,
                      })
                    }
                  />
                </label>
              )}
              <p>{t("projectHint")}</p>
              <div className="modal-actions">
                <button type="button" onClick={() => setScopeEditor(null)}>
                  {t("cancel")}
                </button>
                <button className="primary" type="submit">
                  {t("save")}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {library !== false && api && workspaceData && (
        <TemplateLibrary
          initialSelection={library}
          api={api}
          locale={locale}
          workspace={workspaceData}
          templates={state.templates}
          draft={draft}
          onInsert={insert}
          onChanged={refresh}
          onClose={() => setLibrary(false)}
        />
      )}
      {rename && task && (
        <RenameDialog
          locale={locale}
          title={task.title}
          onSave={(title) => organize(task.id, { title })}
          onClose={() => setRename(false)}
        />
      )}
      {quickSwitch && (
        <QuickSwitch
          tasks={scoped}
          locale={locale}
          onOpen={openTask}
          onClose={() => setQuickSwitch(false)}
        />
      )}
    </div>
  );
}
