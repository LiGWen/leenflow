import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LOCALES, type AgentTask, type TaskStatus } from "../shared/types";
import { projectBoard, taskLane } from "../src/task-board";
import { boardText } from "../src/board-i18n";
import TaskBoard from "../src/TaskBoard";
const task = (
  id: string,
  status: TaskStatus,
  patch: Partial<AgentTask> = {},
): AgentTask => ({
  id,
  status,
  title: id,
  prompt: `Prompt ${id}`,
  mode: "confirm",
  localOnly: true,
  steps: [],
  createdAt: "2026-12-21T10:00:00Z",
  updatedAt: "2026-12-21T10:00:00Z",
  ...patch,
});
describe("任务看板", () => {
  it.each([
    ["ready", "ready"],
    ["running", "running"],
    ["awaiting-approval", "attention"],
    ["completed", "done"],
    ["failed", "done"],
    ["cancelled", "done"],
  ] as const)("%s 映射到 %s", (status, lane) =>
    expect(taskLane(status)).toBe(lane),
  );
  it("结束状态筛选不隐藏活动任务", () => {
    const board = projectBoard(
      [task("a", "completed"), task("b", "failed"), task("c", "running")],
      "",
      "failed",
    );
    expect(board.done.map((t) => t.id)).toEqual(["b"]);
    expect(board.running.map((t) => t.id)).toEqual(["c"]);
  });
  it("搜索不区分大小写，按更新倒序且不修改输入", () => {
    const tasks = [
      task("Report A", "completed"),
      task("Report B", "completed", { updatedAt: "2026-12-22T10:00:00Z" }),
      task("c", "ready"),
    ];
    expect(
      projectBoard(tasks, "report prompt", "all").done.map((t) => t.id),
    ).toEqual(["Report B", "Report A"]);
    expect(tasks[0].id).toBe("Report A");
    expect(projectBoard(tasks, "unknown", "all").done).toEqual([]);
  });
  it("模型名称可搜索，生成正文不进入搜索", () => {
    const a = task("a", "running", {
      steps: [
        {
          id: "s",
          title: "",
          instruction: "",
          reason: "",
          providerId: "p",
          providerName: "Acme",
          model: "Model-X",
          local: true,
          status: "running",
          output: "private body",
        },
      ],
    });
    expect(projectBoard([a], "acme model-x", "all").running).toHaveLength(1);
    expect(projectBoard([a], "private", "all").running).toHaveLength(0);
  });
  it("卡片只给活动任务取消按钮并安全转义", () => {
    const html = renderToStaticMarkup(
      createElement(TaskBoard, {
        tasks: [
          task("<script>bad</script>", "running"),
          task("done", "completed"),
        ],
        providers: [],
        locale: "en",
        onOpen() {},
        onCancel() {},
        onNew() {},
      }),
    );
    expect(html).not.toContain("<script>");
    expect(html.match(/class="board-cancel"/g) ?? []).toHaveLength(1);
    expect(html.match(/class="board-lane/g) ?? []).toHaveLength(4);
  });
  it.each(LOCALES)("%s 看板文案完整", (locale) => {
    for (const key of [
      "hint",
      "ready",
      "attention",
      "running",
      "done",
      "search",
      "all",
      "empty",
      "progress",
      "cancel",
      "endedFilter",
    ] as const)
      expect(boardText(locale, key).length).toBeGreaterThan(0);
  });
});
