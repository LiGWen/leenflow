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
  if (!filter) for (const folder of tree.directories ?? []) {
    let at = root;
    for (const name of folder.split('/')) {
      if (!at.children.has(name)) at.children.set(name,branch());
      at = at.children.get(name)!;
    }
  }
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
  scope:string;
  tree?:ProjectTree;
  setTree:(tree?:ProjectTree)=>void;
  dirty:boolean;
  onMatches:(files:CodeFile[],find:string,replace:string)=>void;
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
  onError, tree, setTree, scope, dirty, onMatches,
}: Props) {
  const [recent,setRecent]=useState<{id:string;name:string}[]>([]);
  const [from,source]=useState('');
  const [to,target]=useState('');
  const [query,search]=useState('');
  const [replacement,replace]=useState('');
  const [results,show]=useState<{id:string;path:string;line:number;preview:string}[]>();
  const [history,log]=useState<string[]>([]);
  const zh=locale.startsWith('zh');
  const L=(cn:string,en:string)=>zh?cn:en;
  useEffect(()=>{
    show(undefined);source('');target('');log([]);search('');replace('');
    void window.leenflow?.recentCodeProjects(scope).then(setRecent).catch(onError);
  },[tree?.id,scope]);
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
  async function choose(recentId?:string) {
    if (!api || busy || disabled || dirty) return;
    setBusy("list");
    try {
      const next = await api.chooseCodeProject(scope,recentId);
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
  async function perform(fn:()=>Promise<void>){
    if(busy||disabled)return;
    setBusy('list');try {await fn()}catch(e){onError(e)}finally{setBusy(undefined)}
  }
  async function stage(){
    if(!api||!tree||!results?.length)return;
    const ids=[...new Set(results.map(r=>r.id))];
    if(ids.length>20||results.length>=200)throw Error(L('结果过多，请缩小搜索范围。','Too many matches. Narrow the search.'));
    const next:CodeFile[]=[];
    for(const id of ids)next.push(await api.openProjectFile(tree.id,id));
    if(active.current)onMatches(next,query,replacement);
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
          disabled={!api || disabled || !!busy || dirty}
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
          <button disabled={disabled||dirty||!!busy} onClick={() => setTree(undefined)}>
            {s("closeTree")}
          </button>
        )}
      </div>
      {dirty && <small>{L('请先保存或关闭修改过的项目标签。','Save or close modified project tabs first.')}</small>}
      {!tree && !!recent.length && <details><summary>{L('最近打开','Recent folders')}</summary>{recent.map(r=><button key={r.id} disabled={disabled||!!busy} onClick={()=>void choose(r.id)}>{r.name}</button>)}</details>}
      {tree && api && root && (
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
          <fieldset className="project-tools" disabled={!!busy||disabled}>
            <button disabled={dirty} onClick={()=>void perform(async()=>setTree(await api.refreshProject(tree.id)))}>↻ {L('刷新目录','Refresh folder')}</button>
            <details><summary>{L('文件和文件夹操作','Files and folders')}</summary>
              <select value={from} onChange={e=>source(e.target.value)} aria-label={L('源路径','Source')}>
                <option value="">{L('选择源文件或文件夹','Choose source')}</option>
                {tree.directories?.map(p=><option key={p} value={p}>{p}/</option>)}
                {tree.files.map(f=><option key={f.id} value={f.parts.join('/')}>{f.parts.join('/')}</option>)}
              </select>
              <input value={to} onChange={e=>target(e.target.value)} placeholder={L('目标相对路径，如 src/Main.java','Target e.g. src/Main.java')}/>
              {(['new','mkdir','move','copy','trash'] as const).map((action,i)=><button key={action} disabled={dirty||(i>1&&!from)||(i!==4&&!to)} onClick={()=>void perform(async()=>{const next=await api.projectChange(tree.id,{action,from:i<2?'':from,to:i===4?'':to});if(next)setTree(next)})}>{L(['新建文件','新建文件夹','重命名 / 移动','复制文件','移入回收站'][i],['New file','New folder','Rename / move','Copy file','Move to trash'][i])}</button>)}
            </details>
            <details><summary>{L('项目搜索与替换','Search and replace')}</summary>
              <input placeholder={L('在磁盘文件中查找','Find on disk')} value={query} maxLength={256} onChange={e=>{search(e.target.value);show(undefined)}}/>
              <button disabled={!query} onClick={()=>void perform(async()=>{if(await api.projectAccess(tree.id,'search'))show(await api.projectSearch(tree.id,query))})}>{L('搜索（前 200 行）','Search (first 200 lines)')}</button>
              {results && <><small>{results.length} {L('行匹配','matching lines')}</small>
                <input placeholder={L('替换为','Replace with')} value={replacement} onChange={e=>replace(e.target.value)}/>
                <button disabled={!results.length||dirty||replacement===query} onClick={()=>void perform(stage)}>{L('替换到编辑区，暂不写盘','Stage replacements only')}</button>
                {results.map(hit=><button key={`${hit.id}-${hit.line}`} onClick={()=>{const parts=tree.files.find(f=>f.id===hit.id)!.parts;void open({id:hit.id,name:parts.at(-1)!,group:[tree.name,...parts.slice(0,-1)].join('/')})}}>{hit.path}:{hit.line} · {hit.preview}</button>)}
              </>}
            </details>
            <details onToggle={e=>{if(e.currentTarget.open)void api.projectLog(tree.id).then(log).catch(onError)}}><summary>{L('操作记录','Session log')}</summary>{history.map((h,i)=><p key={i}>{h}</p>)}</details>
          </fieldset>
        </>
      )}
    </section>
  );
}
