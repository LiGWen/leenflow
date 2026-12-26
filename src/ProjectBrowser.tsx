import { useEffect, useMemo, useRef, useState } from "react";
import { FolderOpen, FileCode } from "lucide-react";
import type { CodeFile, ProjectTree } from "../shared/knowledge";
import type { Locale } from "../shared/types";
import { studioText } from "./studio-i18n";
import { translate } from "./i18n";

interface Branch {
  children: Map<string, Branch>;
  files: { id: string; name: string; group: string }[];
}
function branch(): Branch {
  return { children: new Map(), files: [] };
}
function buildTree(tree: ProjectTree, filter: string) {
  const root = branch();
  for (const { id, parts } of tree.files) {
    if (!parts.join("/").toLowerCase().includes(filter.trim().toLowerCase()))
      continue;
    let at = root;
    for (const name of parts.slice(0, -1)) {
      if (!at.children.has(name)) at.children.set(name, branch());
      at = at.children.get(name)!;
    }
    at.files.push({
      id,
      name: parts.at(-1)!,
      group: [tree.name, ...parts.slice(0, -1)].join("/"),
    });
  }
  return root;
}
interface Props {
  locale: Locale;
  disabled: boolean;
  files: CodeFile[];
  onSelect: (index: number) => void;
  onLoad: (file: CodeFile) => void;
  onError: (e: unknown) => void;
}
export function ProjectBrowser({
  locale,
  disabled,
  files,
  onSelect,
  onLoad,
  onError,
}: Props) {
  const [tree, setTree] = useState<ProjectTree>();
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState<"list" | "open">();
  const active = useRef(false);
  const api = window.leenflow;
  const s = (key: Parameters<typeof studioText>[1]) => studioText(locale, key);
  const root = useMemo(() => tree && buildTree(tree, filter), [tree, filter]);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      void api?.cancelProjectScan();
    };
  }, [api]);
  useEffect(
    () => () => {
      if (tree) void api?.closeCodeProject(tree.id);
    },
    [api, tree],
  );
  async function choose() {
    if (!api || busy || disabled) return;
    setBusy("list");
    try {
      const next = await api.chooseCodeProject();
      if (!next) return;
      if (!active.current) {
        void api.closeCodeProject(next.id);
        return;
      }
      setFilter("");
      setTree(next);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(undefined);
    }
  }
  async function open(item: Branch["files"][number]) {
    if (!api || busy || disabled || !tree) return;
    const index = files.findIndex((f) => f.entryId === item.id);
    if (index >= 0) {
      onSelect(index);
      return;
    }
    if (
      files.length >= 20 ||
      files.some((f) => f.group === item.group && f.name === item.name)
    ) {
      onError(s("errorFile"));
      return;
    }
    setBusy("open");
    try {
      const file = await api.openProjectFile(tree.id, item.id);
      if (active.current) onLoad(file);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(undefined);
    }
  }
  function entries(node: Branch) {
    return (
      <>
        {[...node.children].map(([name, child]) => (
          <details key={name} open={!!filter}>
            <summary>{name}</summary>
            {entries(child)}
          </details>
        ))}
        {node.files.map((item) => (
          <button
            disabled={disabled || !!busy}
            key={item.id}
            onClick={() => void open(item)}
          >
            <FileCode size={14} />
            {item.name}
          </button>
        ))}
      </>
    );
  }
  return (
    <section className="project-browser">
      <div className="studio-row">
        <button
          disabled={!api || disabled || !!busy}
          onClick={() => void choose()}
        >
          <FolderOpen size={15} />
          {s("folder")}
        </button>
        {busy === "list" && (
          <button onClick={() => void api?.cancelProjectScan()}>
            {translate(locale, "stop")}
          </button>
        )}
        {tree && (
          <button disabled={!!busy} onClick={() => setTree(undefined)}>
            {s("closeTree")}
          </button>
        )}
      </div>
      {tree && root && (
        <>
          <strong>
            {tree.name} · {tree.files.length}
            {tree.limited ? " · " + s("limited") : ""}
          </strong>
          <input
            type="search"
            aria-label={s("filterFiles")}
            placeholder={s("filterFiles")}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <div className="project-tree">{entries(root)}</div>
        </>
      )}
    </section>
  );
}
