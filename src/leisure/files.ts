export const mediaTypes =
  ".mp4,.webm,.ogv,.m4v,.mov,.wav,.mp3,.ogg,.oga,.opus,.m4a,.aac,.flac";
const extensions = new Set(mediaTypes.split(","));
export function playable(files: File[]) {
  return (
    files.length > 0 &&
    files.length <= 50 &&
    files.every(
      (f) =>
        f.size > 0 &&
        f.size <= 4 * 1024 ** 3 &&
        extensions.has(f.name.slice(f.name.lastIndexOf(".")).toLowerCase()),
    )
  );
}
export const maxBook = 8 * 1024 ** 2;
export function readPages(buffer: ArrayBuffer, encoding: string) {
  if (!buffer.byteLength || buffer.byteLength > maxBook) throw Error("size");
  const text = new TextDecoder(encoding, { fatal: true })
    .decode(buffer)
    .replace(/\r\n?/g, "\n")
    .trim();
  if (!text || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)) throw Error("text");
  const pages: string[] = [];
  const chapters: { title: string; page: number }[] = [];
  let offset = 0;
  function emit(end: number) {
    while (offset < end) {
      let cut = Math.min(end, offset + 3000);
      if (cut < end) {
        const line = text.slice(offset + 2000, cut).lastIndexOf("\n");
        if (line >= 0) cut = offset + 2000 + line + 1;
        if (/[\ud800-\udbff]/.test(text[cut - 1])) cut--;
      }
      pages.push(text.slice(offset, cut));
      offset = cut;
    }
  }
  const heading =
    /^[ \t]{0,6}(?:#{1,4}[ \t]+|第[零〇一二三四五六七八九十百千万两兩0-9０-９]{1,12}[章回卷节節部篇]|chapter[ \t]+[\divxlcdm]+\b)[^\n]{0,80}$/gim;
  for (const match of text.matchAll(heading)) {
    if (chapters.length >= 2000) break;
    emit(match.index!);
    chapters.push({ title: match[0].trim(), page: pages.length });
  }
  emit(text.length);
  return { pages, chapters };
}
