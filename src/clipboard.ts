export function copyText(text: string): Promise<void> {
  if (window.leenflow) return window.leenflow.writeClipboardText(text);
  return navigator.clipboard.writeText(text);
}
