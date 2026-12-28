import { expect, it } from "vitest";
import {
  checkBudget,
  defaultPolicy,
  rank,
  samples,
  validatePolicy,
  stats,
  benchmark,
} from "../shared/routing";
import { createPlan } from "../electron/planner";
import type { Provider } from "../shared/types";
const a: Provider = {
  name: "A",
  id: "a",
  local: false,
  kind: "gemini",
  enabled: true,
  model: "pro",
  baseUrl: "https://example.org",
  hasApiKey: false,
};
const b = {
  ...a,
  id: "b",
  name: "B",
  local: true,
  baseUrl: "http://localhost:1234",
};
function run(p: Provider, ms: number, amount: number) {
  const task = createPlan(
    {
      prompt: benchmark,
      mode: "auto",
      preferredProviderId: p.id,
      localOnly: false,
    },
    [p],
  );
  Object.assign(task.steps[0], {
    output: p === a ? "43" : "42",
    status: "completed",
    requests: [{ firstMs: ms, reported: { currency: "USD", amount } }],
  });
  return { ...task, workspaceId: "one" };
}
const history = samples([run(a, 500, 0.01), run(b, 15, 0.1)], {
  workspaceId: "one",
});
it("ranks speed, same-currency costs, accuracy and locality separately", () => {
  for (const [strategy, id] of [
    ["cheap", "a"],
    ["fast", "b"],
    ["quality", "a"],
    ["local", "b"],
  ] as const)
    expect(
      rank([a, b], "general", { ...defaultPolicy, strategy }, history)[0]
        .provider.id,
    ).toBe(id);
  expect(stats(b, history, "EUR").cost).toBeUndefined();
  expect(stats({ ...b, model: "new" }, history, "USD").count).toBe(0);
  expect(samples([run(a, 0, 0)], { workspaceId: "two" })).toHaveLength(0);
});
it("fails closed after an unknown cost; rejects invalid limits and over-budget estimates", () => {
  const t = run(a, 0, 0.01);
  t.policy = { ...defaultPolicy, calls: 1 };
  expect(() => checkBudget(t, a, history)).toThrow(/次数/);
  t.policy = { ...defaultPolicy, limit: 0.05 };
  expect(() => checkBudget(t, b, history)).toThrow(/预算/);
  expect(() => checkBudget(t, a, history)).not.toThrow();
  t.steps[0].requests = [{}];
  expect(() => checkBudget(t, a, history)).toThrow(/未知/);
  expect(() => validatePolicy({ ...defaultPolicy, calls: 1.1 })).toThrow();
  expect(() => validatePolicy({ ...defaultPolicy, limit: Infinity })).toThrow();
});
