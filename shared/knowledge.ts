export const sourceLimit = 8 * 1024 * 1024;
export const sourceLimitLabel = `${sourceLimit / 1024 / 1024} MiB`;
export const largeSource = 2_000_000;
export function sourceBytes(text: string, bom = false) {
  return new TextEncoder().encode(text).length + (bom ? 3 : 0);
}
export const codeExtensions = 'ts tsx js jsx mjs cjs vue html css scss py java kt go rs cpp h c cs php rb swift sql md txt json jsonc xml yaml yml liquid gradle kts properties toml cfg ini conf config props targets sh ps1 bat cmd cc cxx hpp csproj sln fs cshtml dart lua r scala groovy svelte less graphql proto csv mod sum cmake'.split(' ');
export type EntryChange = {action:'new'|'mkdir'|'move'|'copy'|'trash'; from?:string; to?:string};
export interface ProjectTree {
  directories?:string[];
  id: string;
  name: string;
  files: { id: string; parts: string[] }[];
  limited: boolean;
}
export interface CodeFile {
  name: string;
  text: string;
  group: string;
  entryId?: string;
  treeId?: string;
  relative?: string;
  revision?: string;
  hasBom?: boolean;
  stamp?: string;
}

// Query segmentation is local; only the excerpts the user reviews may leave the app.
export function questionHits(docs: KnowledgeDocument[], question: string) {
  const words = question.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? [];
  const terms = new Set<string>();
  for (const word of words) {
    if (/\p{Script=Han}/u.test(word)) {
      for (let i = 0; i < word.length - 1 && terms.size < 32; i++)
        terms.add(word.slice(i, i + 2));
    } else if (
      word.length > 1 &&
      ![
        "what",
        "the",
        "this",
        "are",
        "how",
        "and",
        "for",
        "from",
        "with",
        "can",
        "you",
      ].includes(word)
    )
      terms.add(word);
    if (terms.size >= 32) break;
  }
  const matches = searchDocs(docs, [...terms].join(" "));
  if (matches.length) return matches;
  return docs
    .slice(0, 5)
    .map((d) => ({
      name: d.name,
      offset: 1,
      text: d.text.slice(0, 840),
      score: 0,
    }));
}
export interface KnowledgeDocument {
  name: string;
  text: string;
  pdf?: Uint8Array;
}
export const maxText = 500_000;
export function searchDocs(docs: KnowledgeDocument[], query: string) {
  const terms = [
    ...new Set(query.trim().toLowerCase().split(/\s+/).filter(Boolean)),
  ].slice(0, 32);
  if (!terms.length) return [];
  const hits: { name: string; offset: number; text: string; score: number }[] =
    [];
  for (const doc of docs) {
    for (let i = 0; i < doc.text.length; i += 700) {
      const text = doc.text.slice(i, i + 840),
        lower = text.toLowerCase();
      const score = terms.reduce(
        (sum, t) => sum + (lower.includes(t) ? 1 : 0),
        0,
      );
      if (score > 0) hits.push({ name: doc.name, offset: i + 1, text, score });
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 5);
}
