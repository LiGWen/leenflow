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
const sources = new Set(
  "ts tsx js jsx mjs cjs vue html css scss py java kt go rs cpp h c cs php rb swift sql md txt json xml yaml yml liquid".split(
    " ",
  ),
);
export function sourceName(name: string) {
  return (
    name.length <= 180 &&
    !name.startsWith(".") &&
    !/[\\/\x00-\x1f]/.test(name) &&
    !/(?:^|[._-])(?:credentials?|secrets?|id_rsa|private_key|service[-_]account|env)(?:[._-]|$)/i.test(
      name,
    ) &&
    sources.has(extname(name).slice(1).toLowerCase())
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
  close(id?: string) {
    if (!id || this.current?.id === id) this.current = undefined;
  }
  async list(folder: string, signal: AbortSignal): Promise<ProjectTree> {
    if (dirname(folder) === folder || !(await lstat(folder)).isDirectory())
      throw Error("Invalid folder");
    const root = await realpath(folder);
    const tree: ProjectTree = {
      id: randomUUID(),
      name: basename(root),
      files: [],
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
        if (
          name.startsWith(".") ||
          item.isSymbolicLink() ||
          /[\\/\x00-\x1f]/.test(name)
        )
          continue;
        const parts = [...parent, name];
        if (item.isDirectory() && !ignored.has(name.toLowerCase())) {
          if (parts.length <= 16) pending.push(parts);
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
    this.current = { id: tree.id, root, entries };
    return tree;
  }
  async resolve(treeId: string, id: string) {
    const grant = this.current;
    const parts = grant?.entries.get(id);
    if (!grant || grant.id !== treeId || !parts)
      throw Error("Invalid selection");
    const path = join(grant.root, ...parts);
    const stat = await lstat(path);
    if (
      !stat.isFile() ||
      stat.nlink !== 1 ||
      stat.size > 160000 ||
      (await realpath(path)) !== path ||
      grant !== this.current
    )
      throw Error("Invalid file");
    return {
      path,
      group: [basename(grant.root), ...parts.slice(0, -1)].join("/"),
    };
  }
}
