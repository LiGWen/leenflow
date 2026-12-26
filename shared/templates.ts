export const promptLimit = 24_000;
// Only named, single-line placeholders; no expressions or recursive expansion.
const slot = /\{\{([\p{L}\p{N}_ -]{1,32})\}\}/gu;
export function fields(body: string): string[] {
  return [
    ...new Set(
      Array.from(body.matchAll(slot), (match) => match[1].trim()).filter(
        Boolean,
      ),
    ),
  ];
}

export function expand(body: string, values: ReadonlyMap<string, string>) {
  let remaining = promptLimit;
  let missing = false;
  const result = body.replace(slot, (token, raw: string) => {
    if (!raw.trim()) return token;
    const value = values.get(raw.trim());
    if (!value?.trim()) {
      missing = true;
      return token;
    }
    // Bound repeated long inputs before allocating a potentially huge string.
    remaining -= value.length;
    return remaining < 0 ? "" : value;
  });
  const overflow = remaining < 0 || result.length > promptLimit;
  return { text: overflow ? "" : result, overflow, missing };
}

export function appendPrompt(draft: string, addition: string) {
  const next = draft ? `${draft}\n\n${addition}` : addition;
  return next.length <= promptLimit ? next : null;
}
