import { randomUUID } from "node:crypto";
import { lstat, opendir, realpath } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import type { ProjectTree } from "../shared/knowledge";

const ignored = new Set([
  "node_modules",
  "vendor",
  "dist",
  "dist-electron",
  "build",
  "target",
  "release",
  "coverage",
  "__pycache__",
  "venv",
  "out",
]);
import {codeExtensions} from '../shared/knowledge';
import {checkSize, SourceError} from './source-file';
const sources = new Set(codeExtensions);
export function safePart(name:string) {
  return !!name && name.length<=180 && !name.startsWith('.') && !/[. ]$|[<>:"|?*\\/\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(name) &&
    !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(name) && !ignored.has(name.toLowerCase());
}
export function sourceName(name: string) {
  return (
    safePart(name) &&
    !/(?:^|[._-])(?:credentials?|secrets?|id_rsa|private_key|service[-_]account|env)(?:[._-]|$)/i.test(
      name,
    ) &&
    (sources.has(extname(name).slice(1).toLowerCase()) || /^(Makefile|Dockerfile|Jenkinsfile|Gemfile|Procfile)$/i.test(name))
  );
}

// A renderer can request only opaque IDs from the current user-selected tree.
// Listing walks names only. No file contents are read until an individual open.
export class ProjectAccess {
  private current?: {
    id: string;
    root: string;
    entries: Map<string, string[]>;
  };
  activeId(){if(!this.current)throw Error('项目已关闭。');return this.current.id}
  directory(treeId:string) {
    if (!this.current || this.current.id !== treeId) throw Error('项目已关闭，请重新打开。');
    return this.current.root;
  }
  private truncated = false;
  limited(tree:string){this.directory(tree);return this.truncated}
  private generation = 0;
  close(id?: string) {
    if (!id || this.current?.id === id) { this.current = undefined; this.generation++; }
  }
  async list(folder: string, signal: AbortSignal): Promise<ProjectTree> {
    const generation=++this.generation;
    if (dirname(folder) === folder || !(await lstat(folder)).isDirectory())
      throw Error("Invalid folder");
    const root = await realpath(folder);
    const tree: ProjectTree = {
      id: randomUUID(),
      name: basename(root),
      files: [], directories: [],
      limited: false,
    };
    const entries = new Map<string, string[]>();
    const pending: string[][] = [[]];
    let visited = 0;
    while (pending.length) {
      signal.throwIfAborted();
      const parent = pending.shift()!;
      const path = join(root, ...parent);
      if ((await realpath(path)) !== path || !(await lstat(path)).isDirectory())
        continue;
      const dir = await opendir(path);
      for await (const item of dir) {
        signal.throwIfAborted();
        if (++visited > 12000 || entries.size >= 2000) {
          tree.limited = true;
          pending.length = 0;
          break;
        }
        const name = item.name;
        if (!safePart(name) || item.isSymbolicLink()) continue;
        const parts = [...parent, name];
        if (item.isDirectory()) {
          if (parts.length <= 24) {tree.directories!.push(parts.join('/'));pending.push(parts);}
          else tree.limited = true;
        } else if (item.isFile() && sourceName(name)) {
          const id = randomUUID();
          entries.set(id, parts);
          tree.files.push({ id, parts });
        }
      }
    }
    signal.throwIfAborted();
    tree.files.sort((a, b) =>
      a.parts.join("/").localeCompare(b.parts.join("/")),
    );
    if(generation!==this.generation) throw Error('目录已失效');
    this.truncated=tree.limited;
    this.current = { id: tree.id, root, entries };
    return tree;
  }
  entries(tree:string){
    this.directory(tree);
    return this.current!.entries.entries();
  }
  async resolve(treeId: string, id: string) {
    const grant = this.current;
    const parts = grant?.entries.get(id);
    if (!grant || grant.id !== treeId || !parts)
      throw new SourceError('目录授权已失效，请重新打开项目或刷新目录。');
    const path = join(grant.root, ...parts);
    const stat = await lstat(path);
    if (!stat.isFile() || stat.nlink !== 1 || (await realpath(path)) !== path)
      throw new SourceError('仅能打开项目内的普通文件，不支持链接。');
    if (grant !== this.current) throw new SourceError('目录授权已失效，请重新打开项目。');
    checkSize(stat.size);
    return {
      path, stamp: `${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}:${stat.ino}`,
      group: [basename(grant.root), ...parts.slice(0, -1)].join("/"),
    };
  }
}
