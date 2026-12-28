import { randomUUID } from "node:crypto";
import type { AgentTask, Provider, TaskInput, TaskStep } from "../shared/types";
import { rank, defaultPolicy, type Sample } from "../shared/routing";
import { validateTaskInput } from "./validation";

export type TaskCategory = "writing" | "coding" | "analysis" | "general";
export interface PlannedAction {
  title: string;
  instruction: string;
  category: TaskCategory;
}

export function planActions(prompt: string): PlannedAction[] {
  const coding =
    /代码|编程|程序|调试|开发|脚本|\b(code|coding|debug|typescript|python|javascript|sql)\b/i.test(
      prompt,
    );
  const analysis =
    /分析|对比|比较|数据|表格|统计|\b(analy[sz]e|data|compare|csv)\b/i.test(
      prompt,
    );
  const writing =
    /写作|文案|文章|邮件|报告|汇报|总结|翻译|\b(write|writing|report|email|translate)\b/i.test(
      prompt,
    );
  const compound =
    /然后|再帮|并且|并生成|再写|同时|之后|并写|以及|并.*(?:报告|总结)|\bthen\b/i.test(
      prompt,
    );
  if (compound && (coding || analysis) && writing)
    return [
      {
        title: coding ? "梳理需求与实现思路" : "梳理信息与分析依据",
        category: coding ? "coding" : "analysis",
        instruction:
          "先处理原始需求中的技术或分析部分。明确依据、假设、缺失信息与可验证步骤，产出供下一步使用的具体内容。",
      },
      {
        title: "整理并交付最终内容",
        category: "writing",
        instruction:
          "结合原始需求和上一步结果，交付用户所需的最终内容。纠正明显矛盾，保留必要的不确定性说明，不要只重复计划。",
      },
    ];
  return [
    {
      title: coding
        ? "分析需求并生成代码建议"
        : analysis
          ? "分析信息并整理结论"
          : writing
            ? "构思并完成内容"
            : "理解需求并完成回答",
      category: coding
        ? "coding"
        : analysis
          ? "analysis"
          : writing
            ? "writing"
            : "general",
      instruction:
        "直接完成用户需求，给出具体、清晰、可使用的结果；缺少关键数据时指出限制，不编造事实。未获得工具成功结果时，不能声称已执行操作。",
    },
  ];
}

export function recommendProvider(
  providers: Provider[],
  category: TaskCategory,
  preferredId: string,
  localOnly: boolean,
  policy = defaultPolicy,
  history: Sample[] = [],
  prompt = '',
): { provider: Provider; reason: string } {
  const candidates = providers.filter(
    (p) => p.enabled && (!localOnly || p.local),
  );
  if (!candidates.length)
    throw new Error(
      localOnly
        ? "尚无可用的本机模型连接，请先连接本地服务或关闭“仅本机处理”。"
        : "请先在“模型与连接”中添加并启用一个模型。",
    );
  const preferred = candidates.find((p) => p.id === preferredId);
  if (preferred)
    return {
      provider: preferred,
      reason: "使用你指定的模型；本次优先尊重手动选择。",
    };
  const best = rank(candidates, category, policy, history, prompt)[0];
  if(!best) throw Error('已知模型上下文空间不足，请缩短输入或选择其他模型。');
  return best;
}

export function createPlan(
  raw: TaskInput,
  providers: Provider[],
  single = false,
  policy = defaultPolicy,
  history: Sample[] = [],
): AgentTask {
  const input = validateTaskInput(raw);
  if (
    input.preferredProviderId &&
    !providers.some(
      (p) =>
        p.id === input.preferredProviderId &&
        p.enabled &&
        (!input.localOnly || p.local),
    )
  )
    throw new Error("指定的模型不可用或不满足仅本机限制。");
  const now = new Date().toISOString();
  const actions: PlannedAction[] = single
    ? [
        {
          title: "独立回答",
          category: "general",
          instruction: "直接回答原始需求，明确区分事实与假设。",
        },
      ]
    : planActions(input.prompt);
  const steps: TaskStep[] = actions.map((action) => {
    const { provider, reason } = recommendProvider(
      providers,
      action.category,
      input.preferredProviderId,
      input.localOnly,
      policy,
      history,
      input.prompt,
    );
    return {
      id: randomUUID(),
      title: action.title,
      instruction: action.instruction,
      reason,
      providerId: provider.id,
      providerName: provider.name,
      connectionFingerprint: `${provider.kind}|${provider.baseUrl}`,
      model: provider.model,
      local: provider.local,
      status: "pending",
      output: "",
    };
  });
  return {
    id: randomUUID(),
    policy: { strategy:policy.strategy,calls:policy.calls,limit:policy.limit,currency:policy.currency },
    title: input.prompt.slice(0, 36),
    prompt: input.prompt,
    mode: input.mode,
    localOnly: input.localOnly,
    status: "ready",
    steps,
    createdAt: now,
    updatedAt: now,
  };
}
