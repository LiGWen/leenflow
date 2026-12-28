import type { AgentTask, ProviderKind, TaskStep } from "./types";

export const currencies = [
  "USD",
  "CNY",
  "EUR",
  "GBP",
  "JPY",
  "HKD",
  "TWD",
  "KRW",
] as const;
export interface Charge {
  currency: (typeof currencies)[number];
  amount: number;
}
export interface Meter {
  periodId?: string;
  input?: number;
  output?: number;
  total?: number;
  usd?: number;
  durationMs?: number;
  firstMs?: number;
  startedAt?: string;
  reported?: Charge;
  invoice?: Charge;
}
export function charge(value: unknown): Charge | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const { currency, amount } = value as Charge;
  if (
    currencies.includes(currency) &&
    typeof amount === "number" &&
    Number.isFinite(amount) &&
    amount >= 0 &&
    amount < 1e9
  )
    return { currency, amount };
}
export function reported(m: Meter) {
  return charge(m.reported) ?? charge({ currency: "USD", amount: m.usd });
}
// Stream events carry cumulative snapshots, not increments. Never store arbitrary metadata.
export function updateMeter(m: Meter, kind: ProviderKind, payload: any) {
  const u =
    kind === "gemini"
      ? payload?.usageMetadata
      : (payload?.usage ?? payload?.message?.usage);
  if (!u || typeof u !== "object") return;
  const tokens = (n: unknown): n is number =>
    typeof n === "number" &&
    Number.isSafeInteger(n) &&
    n >= 0 &&
    n <= 1_000_000_000;
  const input =
    kind === "gemini"
      ? u.promptTokenCount
      : kind === "anthropic"
        ? u.input_tokens
        : u.prompt_tokens;
  const output =
    kind === "gemini"
      ? u.candidatesTokenCount
      : kind === "anthropic"
        ? u.output_tokens
        : u.completion_tokens;
  const total = kind === "gemini" ? u.totalTokenCount : u.total_tokens;
  if (tokens(input)) m.input = input;
  if (tokens(output)) m.output = output;
  if (tokens(total)) m.total = total;
  const amount =
    charge({ currency: "USD", amount: u.cost_usd }) ??
    charge({ currency: "CNY", amount: u.cost_cny }) ??
    charge({ currency: u.currency, amount: u.cost });
  if (amount) m.reported = amount;
}
export async function measure<T>(
  step: TaskStep,
  emit: (text: string) => void,
  request: (onChunk: (text: string) => void, meter: Meter) => Promise<T>,
  reserve?: (meter: Meter) => () => void,
) {
  const m: Meter = { startedAt: new Date().toISOString() };
  // A rejected reservation is not a model request or a failed benchmark.
  const settle = reserve?.(m);
  (step.requests ??= []).push(m);
  const start = performance.now();
  try {
    return await request((text) => {
      if (text) m.firstMs ??= Math.round(performance.now() - start);
      emit(text);
    }, m);
  } finally {
    m.durationMs = Math.round(performance.now() - start);
    settle?.();
  }
}
export interface RequestRow {
  taskId: string;
  stepId: string;
  index: number;
  meter: Meter;
  time: string;
  finished: boolean;
}
export function summarize(tasks: AgentTask[]) {
  const groups = new Map<
    string,
    { name: string; model: string; rows: RequestRow[] }
  >();
  for (const task of tasks)
    for (const round of [...(task.turns ?? []), task])
      for (const step of round.steps) {
        if (!Array.isArray(step.requests) || !step.requests.length) continue;
        const id = JSON.stringify([
          step.providerId,
          step.connectionFingerprint,
          step.model,
        ]);
        const group = groups.get(id) ?? {
          name: step.providerName,
          model: step.model,
          rows: [] as RequestRow[],
        };
        step.requests.forEach((meter, index) => {
          if (!meter || typeof meter !== "object") return;
          group.rows.push({
            taskId: task.id,
            stepId: step.id,
            index,
            meter,
            time: meter.startedAt ?? step.startedAt ?? round.createdAt,
            finished: ["completed", "failed", "cancelled"].includes(
              task.status,
            ),
          });
        });
        groups.set(id, group);
      }
  return Array.from(groups, ([id, group]) => {
    function sum(key: "total" | "input" | "output" | "durationMs" | "firstMs") {
      const values = group.rows
        .map(({ meter: m }) =>
          key === "total" &&
          m.total === undefined &&
          m.input !== undefined &&
          m.output !== undefined
            ? m.input + m.output
            : m[key],
        )
        .filter(
          (n): n is number =>
            typeof n === "number" && Number.isFinite(n) && n >= 0,
        );
      return { value: values.reduce((a, b) => a + b, 0), n: values.length };
    }
    const totals = new Map<string, number>();
    let covered = 0;
    for (const { meter } of group.rows) {
      const cost = charge(meter.invoice) ?? reported(meter);
      if (cost) {
        totals.set(
          cost.currency,
          (totals.get(cost.currency) ?? 0) + cost.amount,
        );
        covered++;
      }
    }
    return {
      id,
      name: group.name,
      model: group.model,
      rows: group.rows,
      count: group.rows.length,
      input: sum("input"),
      output: sum("output"),
      total: sum("total"),
      costs: [...totals],
      covered,
      duration: sum("durationMs"),
      first: sum("firstMs"),
    };
  });
}
