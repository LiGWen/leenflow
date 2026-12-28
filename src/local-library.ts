import { maxText, type KnowledgeDocument } from "../shared/knowledge";
const prefix = "lf.library.1:";
export const libraryKey = (workspace: string, project = "") =>
  prefix + JSON.stringify([workspace, project]);
export async function droppedText(file: File) {
  if (
    !file ||
    file.size > 8 * 1024 * 1024 ||
    file.name.length > 180 ||
    !/\.(txt|md|csv)$/i.test(file.name) ||
    /^(?:\.|credentials|secrets?|id_rsa|\.env)/i.test(file.name)
  )
    throw Error("Unsupported text");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(
    await file.arrayBuffer(),
  );
  if (!text.trim() || text.length > maxText || text.includes("\0"))
    throw Error("Invalid text");
  return { name: file.name, text };
}
export function snapshot(docs: KnowledgeDocument[]) {
  if (!Array.isArray(docs) || docs.length > 10) throw Error("Invalid library");
  const names = new Set<string>();
  const plain = docs.map(({ name, text }) => {
    if (
      typeof name !== "string" ||
      !name ||
      name.length > 180 ||
      names.has(name) ||
      typeof text !== "string" ||
      !text.trim() ||
      text.length > maxText
    )
      throw Error("Invalid document");
    names.add(name);
    return { name, text };
  });
  const json = JSON.stringify(plain);
  if (json.length > 2_000_000) throw Error("Library too large");
  return json;
}
export function loadLibrary(key: string): {
  docs: KnowledgeDocument[];
  failed: boolean;
} {
  try {
    const value = localStorage.getItem(key);
    return {
      docs: value ? JSON.parse(snapshot(JSON.parse(value))) : [],
      failed: false,
    };
  } catch {
    return { docs: [], failed: true };
  }
}
export function removeLibrary(
  kind: "workspace" | "project",
  id: string,
  storage: Storage = localStorage,
) {
  for (let i = storage.length - 1; i >= 0; i--) {
    const key = storage.key(i);
    if (!key?.startsWith(prefix)) continue;
    const scope = JSON.parse(key.slice(prefix.length));
    if (scope[kind === "workspace" ? 0 : 1] === id) storage.removeItem(key);
  }
}
