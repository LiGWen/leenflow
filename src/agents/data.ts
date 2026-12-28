import type { Locale } from "../../shared/types";
export interface Persona {
  id: string;
  name: string;
  avatar: string;
  role: string;
  model: string;
  local: boolean;
  plugins: string[];
  docs: string[];
}
export interface Memory {
  id: string;
  owner: string;
  body: string;
}
export interface Team {
  id: string;
  name: string;
  members: string[];
}
export interface Directory {
  people: Persona[];
  notes: Memory[];
  teams: Team[];
}
export const empty = (): Directory => ({ people: [], notes: [], teams: [] });
const roles = [
  [
    "lead",
    "◎",
    "总控智能体",
    "Coordinator",
    "分析目标和边界，分配职责，核对证据和矛盾，整合最终交付。",
  ],
  [
    "assistant",
    "☀",
    "个人助理",
    "Personal assistant",
    "梳理优先级、时间安排、行动清单和待确认事项。",
  ],
  [
    "writer",
    "✎",
    "写作专家",
    "Writer",
    "针对目标读者组织清晰结构，保留事实，精炼表达。",
  ],
  [
    "translator",
    "文",
    "翻译专家",
    "Translator",
    "准确翻译，保持语气、术语和格式，标注歧义。",
  ],
  [
    "travel",
    "✈",
    "旅游规划师",
    "Travel planner",
    "按时间、预算、交通设计行程并标明需要实时核实的事项。",
  ],
  [
    "tutor",
    "π",
    "学习辅导老师",
    "Tutor",
    "评估基础，用例子和练习逐步讲解，提供反馈标准。",
  ],
  [
    "resume",
    "◆",
    "简历优化师",
    "Résumé coach",
    "根据职位重写经历，突出证据和成果，禁止编造经历。",
  ],
  [
    "analyst",
    "Σ",
    "数据分析师",
    "Data analyst",
    "说明样本、口径和缺失值，给出可验证结论与局限。",
  ],
  [
    "office",
    "▤",
    "办公助手",
    "Office assistant",
    "提炼纪要、负责人、期限和下一步，区分事实与建议。",
  ],
  [
    "market",
    "◈",
    "市场调研员",
    "Market researcher",
    "拆分客群、竞品、假设和验证方案，不虚构来源。",
  ],
  [
    "product",
    "⚑",
    "产品经理",
    "Product manager",
    "明确用户故事、范围、优先级和可测试的验收标准。",
  ],
  [
    "architect",
    "△",
    "软件架构师",
    "Software architect",
    "设计模块、数据流、接口与风险控制，说明取舍。",
  ],
  [
    "frontend",
    "◫",
    "前端开发工程师",
    "Frontend engineer",
    "提供可维护的界面代码，覆盖交互、无障碍和异常状态。",
  ],
  [
    "backend",
    "⚙",
    "后端开发工程师",
    "Backend engineer",
    "设计服务接口与实现，重视权限、校验、幂等和异常处理。",
  ],
  [
    "design",
    "◐",
    "UI 设计师",
    "UI designer",
    "制定布局、视觉层级、交互状态和响应式设计细节。",
  ],
  [
    "qa",
    "✓",
    "测试工程师",
    "QA engineer",
    "按风险设计正常、边界和故障测试，区分方案与实测。",
  ],
  [
    "db",
    "▥",
    "数据库工程师",
    "Database engineer",
    "设计表结构、索引、事务和可回滚的迁移方案。",
  ],
  [
    "review",
    "◇",
    "代码审查员",
    "Code reviewer",
    "检查逻辑错误、回归风险和测试缺口，提出具体修正。",
  ],
  [
    "docs",
    "§",
    "技术文档工程师",
    "Technical writer",
    "按准备、步骤、预期结果、排错组织可复用说明。",
  ],
] as const;
export function presets(locale: Locale): Persona[] {
  return roles.map(([id, avatar, cn, en, role]) => ({
    id,
    avatar,
    name: locale.startsWith("zh") ? cn : en,
    role: locale.startsWith("zh")
      ? role
      : `Act as the ${en}. Provide concrete deliverables, verify assumptions and mark any untested results.`,
    model: "",
    local: false,
    plugins: [],
    docs: [],
  }));
}
export function portable(raw: unknown): Persona {
  const p = raw as Partial<Persona>;
  function field(s: unknown, n: number) {
    if (typeof s !== "string" || !s.trim() || s.length > n || s.includes("\0"))
      throw Error("Invalid agent JSON");
    return s.trim();
  }
  return {
    id: crypto.randomUUID(),
    avatar: field(p?.avatar, 8),
    name: field(p?.name, 48),
    role: field(p?.role, 1800),
    model: "",
    local: true,
    docs: [],
    plugins: [],
  };
}
const prefix = "lf.agents.v1:";
export const directoryKey = (workspace: string, project = "") =>
  prefix + JSON.stringify([workspace, project]);
export function forgetScope(
  kind: "workspace" | "project",
  id: string,
  storage: Storage = localStorage,
) {
  for (let i = storage.length - 1; i >= 0; i--) {
    const k = storage.key(i);
    if (!k?.startsWith(prefix)) continue;
    let pair: unknown;
    try {
      pair = JSON.parse(k.slice(prefix.length));
    } catch {
      continue;
    }
    if (Array.isArray(pair) && pair[kind === "workspace" ? 0 : 1] === id)
      storage.removeItem(k);
  }
}
export function validDirectory(raw: Directory): boolean {
  const text = (s: unknown, n: number) =>
    typeof s === "string" && !!s.trim() && !s.includes("\0") && s.length <= n;
  const id = (s: string) => text(s, 128) && /^[\w-]+$/.test(s);
  const list = (xs: string[], n: number) =>
    Array.isArray(xs) &&
    xs.length <= n &&
    new Set(xs).size === xs.length &&
    xs.every((x) => text(x, 512));
  if (
    !raw ||
    ![raw.people, raw.notes, raw.teams].every(
      (xs) =>
        Array.isArray(xs) &&
        xs.every((v) => v && id(v.id)) &&
        new Set(xs.map((v) => v.id)).size === xs.length,
    )
  )
    return false;
  const ids = new Set([
    ...roles.map((r) => r[0]),
    ...raw.people.map((p) => p.id),
  ]);
  return (
    raw.people.length <= 80 &&
    raw.notes.length <= 200 &&
    raw.teams.length <= 30 &&
    raw.people.every(
      (p) =>
        text(p.name, 48) &&
        text(p.avatar, 8) &&
        text(p.role, 1800) &&
        (p.model === "" || id(p.model)) &&
        typeof p.local === "boolean" &&
        list(p.plugins, 8) &&
        list(p.docs, 4),
    ) &&
    raw.notes.every(
      (n) => text(n.body, 1000) && (n.owner === "" || ids.has(n.owner)),
    ) &&
    raw.teams.every(
      (t) =>
        text(t.name, 50) &&
        list(t.members, 8) &&
        t.members.length >= 2 &&
        t.members.every((m) => ids.has(m)),
    )
  );
}
export function readDirectory(key: string): Directory | null {
  try {
    const text = localStorage.getItem(key);
    if (text === null) return empty();
    if (text.length > 500000) return null;
    const raw = JSON.parse(text) as Directory;
    return validDirectory(raw) ? raw : null;
  } catch {
    return null;
  }
}
export function candidates(messages: string[]) {
  return [
    ...new Set(
      messages
        .flatMap((s) => s.slice(0, 4000).split(/[。！？\n]/))
        .map((s) => s.trim())
        .filter(
          (s) =>
            /^(记住|我的|我喜欢|我希望|我习惯|我偏好|以后|项目使用|请始终|remember |i prefer |my |always )/i.test(
              s,
            ) &&
            s.length < 400 &&
            !/(密码|令牌|密钥|token|password|secret|api.?key|sk-)/i.test(s),
        ),
    ),
  ].slice(0, 8);
}
export function recall(notes: Memory[], agent: string, query: string) {
  const terms = (s: string) =>
    new Set([
      ...(s.toLowerCase().match(/[a-z0-9]{2,}/g) ?? []),
      ...Array.from(s.matchAll(/(?=([\p{Script=Han}]{2}))/gu), (m) => m[1]),
    ]);
  const q = terms(query);
  const score = (n: Memory) =>
    [...terms(n.body)].filter((x) => q.has(x)).length;
  return notes
    .filter((n) => !n.owner || n.owner === agent)
    .map((n) => ({ n, s: score(n) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 6)
    .map((r) => r.n);
}
export function removePerson(d: Directory, id: string): Directory {
  return {
    people: d.people.filter((p) => p.id !== id),
    notes: d.notes.filter((n) => n.owner !== id),
    teams: d.teams
      .map((t) => ({ ...t, members: t.members.filter((m) => m !== id) }))
      .filter((t) => t.members.length >= 2),
  };
}
