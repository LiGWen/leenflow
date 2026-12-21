export function validateArtifact(value: unknown): {
  name: string;
  content: string;
} {
  if (!value || typeof value !== "object") throw new Error("导出内容无效。");
  const { name, content } = value as { name: unknown; content: unknown };
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.length > 240 ||
    typeof content !== "string" ||
    content.length > 1_000_000
  )
    throw new Error("文件名或内容无效，最多导出 100 万字符。");
  // Renderer-provided paths are never used as paths; the native save dialog owns destination selection.
  let safeName = name
    .split(/[\\/]/)
    .pop()!
    .replace(/[<>:"|?*\x00-\x1f]/g, "_")
    .replace(/[. ]+$/g, "");
  if (
    !safeName ||
    /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(safeName)
  )
    safeName = `artifact-${safeName || "output"}.txt`;
  return { name: safeName, content };
}
