/** Clipboard access is write-only plain text with a bounded payload. */
export function validateClipboardText(value: unknown): string {
  if (typeof value !== "string" || value.length > 1_000_000)
    throw new Error("复制内容必须为不超过 100 万字符的文本。");
  return value;
}
