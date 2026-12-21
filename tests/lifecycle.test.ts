import { afterEach, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AppStore } from "../electron/store";
import { TaskEngine } from "../electron/task-engine";

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0))
    rmSync(folder, { recursive: true, force: true });
});
it("完成通知中立刻追问不会受旧回合清理影响", async () => {
  const folder = mkdtempSync(join(tmpdir(), "leenflow-immediate-"));
  folders.push(folder);
  const store = new AppStore(folder, {
    available: () => true,
    encrypt: (s) => s,
    decrypt: (s) => s,
  });
  const provider = store.saveProvider({
    name: "Local",
    kind: "openai-compatible",
    model: "test",
    baseUrl: "http://127.0.0.1:11434/v1",
    enabled: true,
  });
  const input = {
    prompt: "first",
    mode: "auto" as const,
    localOnly: true,
    preferredProviderId: provider.id,
  };
  let calls = 0;
  let error: unknown;
  let done!: () => void;
  const finished = new Promise<void>((resolve) => {
    done = resolve;
  });
  const engine = new TaskEngine(
    store,
    (update) => {
      if (update.status !== "completed") return;
      try {
        if (!update.turns?.length) {
          engine.continue(update.id, { ...input, prompt: "second" });
          engine.start(update.id);
        } else done();
      } catch (caught) {
        error = caught;
        done();
      }
    },
    async (_p, _k, _messages, _signal, chunk) => {
      calls++;
      chunk("reply");
      return "reply";
    },
  );
  const task = engine.create(input);
  engine.start(task.id);
  await finished;
  expect(error).toBeUndefined();
  expect(calls).toBe(2);
  expect(store.task(task.id).turns).toHaveLength(1);
  expect(store.task(task.id).status).toBe("completed");
});

it("确认通知中可立刻批准下一步，不丢失新的执行控制器", async () => {
  const folder = mkdtempSync(join(tmpdir(), "leenflow-immediate-"));
  folders.push(folder);
  const store = new AppStore(folder, {
    available: () => true,
    encrypt: (s) => s,
    decrypt: (s) => s,
  });
  const provider = store.saveProvider({
    name: "Local",
    kind: "openai-compatible",
    model: "test",
    baseUrl: "http://127.0.0.1:11434/v1",
    enabled: true,
  });
  let error: unknown;
  let done!: () => void;
  const finished = new Promise<void>((resolve) => {
    done = resolve;
  });
  const engine = new TaskEngine(
    store,
    (update) => {
      try {
        if (update.status === "awaiting-approval") engine.approve(update.id);
        if (update.status === "completed") done();
      } catch (caught) {
        error = caught;
        done();
      }
    },
    async (_p, _k, _messages, _signal, chunk) => {
      chunk("reply");
      return "reply";
    },
  );
  const task = engine.create({
    prompt: "分析两个方案，然后写一份报告",
    mode: "confirm",
    localOnly: true,
    preferredProviderId: provider.id,
  });
  engine.start(task.id);
  await finished;
  expect(error).toBeUndefined();
  expect(
    store.task(task.id).steps.every((step) => step.status === "completed"),
  ).toBe(true);
});
