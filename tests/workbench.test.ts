import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LOCALES, type AgentTask } from "../shared/types";
import { validateClipboardText } from "../electron/clipboard";
import { findConversations } from "../src/conversation-search";
import { workbenchText } from "../src/workbench-i18n";
import ArtifactDrawer from "../src/ArtifactDrawer";
import QuickSwitch from "../src/QuickSwitch";

describe("只写文本剪贴板", () => {
  it("原样保留空白、代码及百万字符边界", () => {
    expect(validateClipboardText("  code\n")).toBe("  code\n");
    expect(validateClipboardText("")).toBe("");
    expect(validateClipboardText("x".repeat(1_000_000))).toHaveLength(
      1_000_000,
    );
  });
  it("拒绝非字符串和过量输入", () => {
    for (const value of [null, undefined, {}, 123, "x".repeat(1_000_001)])
      expect(() => validateClipboardText(value)).toThrow();
  });
});
const task = (id: string, patch: Partial<AgentTask> = {}): AgentTask => ({
  id,
  title: `Title ${id}`,
  prompt: `Message ${id}`,
  mode: "confirm",
  localOnly: true,
  status: "completed",
  steps: [],
  createdAt: "2026-12-21T10:00:00Z",
  updatedAt: "2026-12-21T10:00:00Z",
  ...patch,
});
describe("快速切换搜索", () => {
  it("只搜索输入范围，忽略大小写，支持多个关键词", () => {
    const tasks = [task("a", { title: "My REPORT" }), task("b")];
    expect(findConversations(tasks, "report message").map((t) => t.id)).toEqual(
      ["a"],
    );
    expect(findConversations(tasks, "no match")).toEqual([]);
    expect(findConversations([], "")).toEqual([]);
  });
  it("搜索历史用户消息与模型，不搜索生成内容", () => {
    const a = task("a", {
      turns: [
        {
          id: "turn",
          prompt: "previous request",
          steps: [],
          status: "completed",
          createdAt: "",
        },
      ],
      steps: [
        {
          id: "s",
          title: "step",
          instruction: "",
          reason: "",
          providerId: "p",
          providerName: "Acme",
          model: "Model-X",
          local: true,
          status: "completed",
          output: "secret generated body",
        },
      ],
    });
    expect(findConversations([a], "previous")).toHaveLength(1);
    expect(findConversations([a], "acme model-x")).toHaveLength(1);
    expect(findConversations([a], "secret")).toHaveLength(0);
  });
  it("按更新时间降序且不改变输入数组", () => {
    const tasks = [task("a"), task("b", { updatedAt: "2026-12-22T10:00:00Z" })];
    expect(findConversations(tasks, " ").map((t) => t.id)).toEqual(["b", "a"]);
    expect(tasks.map((t) => t.id)).toEqual(["a", "b"]);
  });
  it("最多渲染50项结果并转义用户内容", () => {
    const html = renderToStaticMarkup(
      createElement(QuickSwitch, {
        tasks: Array.from({ length: 60 }, (_, n) =>
          task(`${n}`, { title: "<script>bad</script>" }),
        ),
        locale: "en",
        onOpen() {},
        onClose() {},
      }),
    );
    expect((html.match(/role="option"/g) ?? []).length).toBe(50);
    expect(html).not.toContain("<script>");
    expect(html).toContain('role="combobox"');
    expect(html).toContain("current workspace and project");
  });
});
describe("独立生成内容面板", () => {
  it("将脚本和HTML只呈现为转义文本，默认无网络嵌入", () => {
    const html = renderToStaticMarkup(
      createElement(ArtifactDrawer, {
        part: {
          kind: "artifact",
          name: "<img onerror=bad>.html",
          language: "html",
          content: '<script>alert(1)</script>\n<img src="https://bad.example">',
        },
        locale: "en",
        onClose() {},
        onNotice() {},
        onError() {},
      }),
    );
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<iframe");
    expect(html).not.toContain("<webview");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("2 lines");
    expect(html).toContain("No project files have been changed.");
  });
  it.each(LOCALES)("%s 新增交互文案齐全", (locale) => {
    for (const key of [
      "board",
      "quickOpen",
      "quickHint",
      "quickPlaceholder",
      "noResults",
      "quickKeyboard",
      "viewContent",
      "lines",
    ] as const) {
      expect(workbenchText(locale, key).length).toBeGreaterThan(0);
    }
    if (locale !== "en")
      expect(workbenchText(locale, "viewContent")).not.toBe(
        workbenchText("en", "viewContent"),
      );
  });
});
