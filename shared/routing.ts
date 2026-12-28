import type { AgentTask, Provider, TaskStep } from "./types";
import { charge, reported, type Charge } from "./usage";
export const modes = ["balanced", "quality", "fast", "cheap", "local"] as const;
export type Strategy = (typeof modes)[number];
export type Policy = {
  strategy: Strategy;
  currency: Charge["currency"];
  limit: number;
  calls: number;
  daily?: number;
  monthly?: number;
  profiles?: Capability[];
};
export const defaultPolicy: Policy = {
  strategy: "balanced",
  currency: "USD",
  limit: 0,
  calls: 0,
};
import { demand, fingerprint, matchProbe, probes, probeKeys, type Capability, validateCapabilities } from './benchmarks';
export const benchmark = probes.general.prompt;
export function validatePolicy(p: Policy): Policy {
  if (
    !p ||
    !modes.includes(p.strategy) ||
    !charge({ currency: p.currency, amount: p.limit }) ||
    !Number.isInteger(p.calls) ||
    p.calls < 0 ||
    p.calls > 100 ||
    [p.daily,p.monthly].some(amount=>amount!==undefined&&!charge({currency:p.currency,amount}))
  )
    throw Error("模型策略或预算无效。");
  return {
    ...(p.daily!==undefined?{daily:p.daily}:{}),
    ...(p.monthly!==undefined?{monthly:p.monthly}:{}),
    ...(p.profiles!==undefined?{profiles:validateCapabilities(p.profiles)}:{}),
    strategy: p.strategy,
    currency: p.currency,
    limit: p.limit,
    calls: p.calls,
  };
}
export type Category = "coding" | "writing" | "analysis" | "general";
const patterns = {
  coding: /coder|code|codestral|devstral/i,
  analysis: /reason|deepseek-r1|qwq|\bo[134](?:-|$)|thinking/i,
  writing: /claude|gpt|qwen|gemini|llama|deepseek/i,
  general: /instruct|chat|gpt|claude|gemini|qwen/i,
};
const bill = (m: NonNullable<TaskStep["requests"]>[number]) =>
  charge(m.invoice) ?? reported(m);
export function samples(
  tasks: AgentTask[],
  scope: Pick<AgentTask, "workspaceId" | "projectId">,
) {
  return tasks
    .filter(
      (t) =>
        t.workspaceId === scope.workspaceId && t.projectId === scope.projectId,
    )
    .flatMap((t) =>
      [...(t.turns ?? []), t].flatMap((r) =>
        r.steps
          .filter(
            (s) =>
              s.requests?.length && ["completed", "failed"].includes(s.status),
          )
          .map((step) => ({ step, probe: matchProbe(r.prompt) })),
      ),
    )
    .sort((a, b) =>
      (b.step.startedAt ?? "").localeCompare(a.step.startedAt ?? ""),
    );
}
export type Sample = ReturnType<typeof samples>[number];
export function stats(p: Provider, history: Sample[], currency: string) {
  const rows = history
    .filter(
      ({ step: s }) =>
        s.providerId === p.id &&
        s.connectionFingerprint === `${p.kind}|${p.baseUrl}` &&
        s.model === p.model,
    )
    .slice(0, 30);
  const ok = rows.filter((r) => r.step.status === "completed");
  const tested = rows.filter(r=>r.probe);
  const correct=(r:Sample)=>!!r.probe && r.step.status==='completed' && probes[r.probe].pass(r.step.output);
  const passed = tested.filter(correct).length;
  const byCategory=probeKeys.map(category=>{
    const tests=tested.filter(r=>r.probe===category);
    return {category,passed:tests.filter(correct).length,tests:tests.length};
  });
  const requests = ok.flatMap((r) => r.step.requests ?? []);
  const rate=requests.filter(m=>m.output && m.output>1 && m.durationMs!==undefined && m.firstMs!==undefined && m.durationMs>m.firstMs);
  const throughput=rate.length?1000*rate.reduce((n,m)=>n+m.output!-1,0)/rate.reduce((n,m)=>n+m.durationMs!-m.firstMs!,0):undefined;
  const costs = requests
    .map(bill)
    .filter((c): c is Charge => c?.currency === currency);
  const ms = requests
    .map((m) => m.firstMs ?? m.durationMs)
    .filter(
      (n): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0,
    );
  return {
    count: rows.length,
    ok: ok.length,
    tests: tested.length,
    byCategory,throughput,
    passed,
    latency: ms.length
      ? Math.round(ms.reduce((a, b) => a + b, 0) / ms.length)
      : undefined,
    cost:
      costs.length === requests.length && costs.length
        ? costs.reduce((n, c) => n + c.amount, 0) / costs.length
        : undefined,
  };
}
export function rank(
  providers: Provider[],
  category: Category,
  policy: Policy,
  history: Sample[],
  prompt = '',
) {
  const {tokens,complex,vision}=demand(prompt);
  const profile=(p:Provider)=>policy.profiles?.find(x=>x.key===fingerprint(p));
  return providers
    .filter(p=>!profile(p)?.context || profile(p)!.context>=tokens)
    .map((provider) => {
      const data = stats(provider, history, policy.currency);
      const match = patterns[category].test(
        `${provider.name} ${provider.model}`,
      );
      const reliability = (data.ok + 1) / (data.count + 2);
      const skill=data.byCategory.find(s=>s.category===category)!;
      const accuracy = (data.passed + 2*skill.passed + 1) / (data.tests + 2*skill.tests + 2);
      const speed = data.latency===undefined ? 0 : 1000/(1000+data.latency);
      const cost = data.cost === undefined ? 0 : 1 / (1 + data.cost*100);
      const quality = 0.4 * reliability + 0.4 * accuracy + 0.2 * Number(match);
      const scores = {
        balanced: quality + 0.2 * speed + (complex?0.08:0.25) * cost,
        quality,
        fast: speed,
        cheap: cost,
        local: Number(provider.local),
      };
      const within =
        !policy.limit || data.cost === undefined || data.cost <= policy.limit;
      const imageMatch = vision && !!profile(provider)?.vision;
      const reason = `${policy.strategy} · ${category} · ${imageMatch ? '图片偏好匹配（仅文本） · ' : ''}${complex?'复杂':'常规'} · 专项 ${skill.passed}/${skill.tests} · 名称规则${match ? "匹配" : "未匹配"} · 成功 ${data.ok}/${data.count} · 测试 ${data.passed}/${data.tests} · ${data.latency ?? "—"} ms · ${policy.currency} ${data.cost?.toFixed(6) ?? "—"}/次`;
      return {
        provider,
        reason,
        score: scores[policy.strategy] + (imageMatch ? 0.15 : 0),
        quality,
        within,
      };
    })
    .sort(
      (a, b) =>
        Number(b.within) - Number(a.within) ||
        b.score - a.score ||
        b.quality - a.quality,
    );
}
// Stops further calls, never promises an upper bound on a provider's final bill.
export function checkBudget(
  task: AgentTask,
  provider: Provider,
  history: Sample[],
) {
  const p = task.policy;
  if (!p || (!p.limit && !p.calls)) return;
  const meters = task.steps.flatMap((s) => s.requests ?? []);
  if (p.calls && meters.length >= p.calls)
    throw Error("已达到本轮模型请求次数上限。");
  if (!p.limit) return;
  let spent = 0;
  for (const m of meters) {
    const c = bill(m);
    if (!c || c.currency !== p.currency)
      throw Error("上次请求费用未知或币种不符，已暂停后续调用。");
    spent += c.amount;
  }
  const estimate = stats(provider, history, p.currency).cost;
  if (spent >= p.limit || spent + (estimate ?? 0) > p.limit)
    throw Error("已达到或预计超过本轮费用预算。");
}
