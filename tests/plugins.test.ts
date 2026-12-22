import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { PluginManager, validateToolArguments } from "../electron/plugins";
import { McpClient } from "../electron/mcp";
import type { Fetcher } from "../electron/providers";
import { pluginLabels } from "../src/plugin-i18n";
import { LOCALES } from "../shared/types";
const dirs: string[] = [];
afterEach(() =>
  dirs.splice(0).forEach((d) => rmSync(d, { force: true, recursive: true })),
);
const secrets = {
  available: () => true,
  encrypt: (s: string) => Buffer.from(s).toString("base64"),
  decrypt: (s: string) => Buffer.from(s, "base64").toString(),
};
const tool = {
  name: "note",
  description: "Note",
  inputSchema: {
    type: "object",
    properties: { q: { type: "string", maxLength: 20 } },
    required: ["q"],
    additionalProperties: false,
  },
};
function mock(sse = false) {
  const requests: any[] = [];
  const fetcher = vi.fn(async (_url, init) => {
    const request = JSON.parse(String(init?.body));
    requests.push({ request, init });
    if (request.method === "notifications/initialized")
      return new Response(null, { status: 202 });
    const result =
      request.method === "initialize"
        ? { protocolVersion: "2025-03-26", capabilities: { tools: {} } }
        : request.method === "tools/list"
          ? { tools: [tool] }
          : { content: [{ type: "text", text: "result" }] };
    const json = JSON.stringify({ jsonrpc: "2.0", id: request.id, result });
    return new Response(sse ? `data: ${json}\n\n` : json, {
      headers: {
        "Content-Type": sse ? "text/event-stream" : "application/json",
        "Mcp-Session-Id": "session-safe",
      },
    });
  }) as unknown as Fetcher;
  return { requests, fetcher };
}
function setup(fetcher = mock().fetcher) {
  const dir = mkdtempSync(join(tmpdir(), "lf-plugins-"));
  dirs.push(dir);
  return { dir, manager: new PluginManager(dir, secrets, fetcher) };
}
describe("插件配置、MCP与技能", () => {
  it.each([false, true])(
    "初始化、会话和工具调用支持JSON/SSE %s",
    async (sse) => {
      const { requests, fetcher } = mock(sse);
      const client = new McpClient(
        "http://127.0.0.1/mcp",
        "test-token",
        fetcher,
      );
      const signal = new AbortController().signal;
      await client.initialize(signal);
      expect(await client.tools(signal)).toEqual([tool]);
      expect(await client.call("note", { q: "x" }, signal)).toBe("result");
      expect(requests[1].init.headers["Mcp-Session-Id"]).toBe("session-safe");
      expect(requests[0].init.redirect).toBe("error");
      expect(requests[0].init.credentials).toBe("omit");
      expect(requests[0].init.headers.Authorization).toBe("Bearer test-token");
    },
  );
  it("Token加密不返回界面，完整路径变化也需重输或清除", () => {
    const { manager, dir } = setup();
    const p = manager.saveMcp({
      name: "test",
      url: "https://example.com/mcp",
      token: "SECRET_MARKER",
      enabled: false,
    });
    expect(JSON.stringify(manager.list())).not.toContain("SECRET_MARKER");
    expect(readFileSync(join(dir, "plugins.json"), "utf8")).not.toContain(
      "SECRET_MARKER",
    );
    expect(() =>
      manager.saveMcp({
        id: p.id,
        name: "test",
        url: "https://example.com/other",
        enabled: false,
      }),
    ).toThrow();
    expect(() =>
      manager.saveMcp({
        id: p.id,
        name: "test",
        url: "https://example.com/other",
        enabled: false,
        clearToken: true,
      }),
    ).not.toThrow();
  });
  it("禁止不安全地址和头注入，安全存储不可用不保存token", () => {
    const { manager, dir } = setup();
    for (const url of [
      "http://example.com/mcp",
      "file:///x",
      "https://user:pass@example.com/mcp",
      "https://example.com/mcp?token=x",
    ])
      expect(() =>
        manager.saveMcp({ name: "x", url, enabled: false }),
      ).toThrow();
    expect(() =>
      manager.saveMcp({
        name: "x",
        url: "https://example.com",
        enabled: false,
        token: "x\r\nHeader:y",
      }),
    ).toThrow();
    const unavailable = new PluginManager(dir, {
      ...secrets,
      available: () => false,
    });
    expect(() =>
      unavailable.saveMcp({
        name: "x",
        url: "https://example.com",
        enabled: false,
        token: "x",
      }),
    ).toThrow();
  });
  it("默认示例禁用，导入仅保存文本，支持frontmatter与大小限制", () => {
    const { manager } = setup();
    expect(manager.list().every((p) => !p.enabled)).toBe(true);
    const p = manager.importSkill(
      "SKILL.md",
      "---\nname: sample\ndescription: Test guide\n---\nNever execute `rm`.",
    );
    expect(p.kind).toBe("skill");
    expect(p.name).toBe("sample");
    expect(p.enabled).toBe(false);
    expect(() => manager.importSkill("huge", "x".repeat(65537))).toThrow();
    expect(() => manager.snapshot([p.id], false)).toThrow();
    manager.setEnabled(p.id, true);
    expect(manager.skills(manager.snapshot([p.id], false))).toHaveLength(1);
  });
  it("刷新不隐式启用，旧授权在启停后失效，仅本机拒绝远程", async () => {
    const { manager } = setup();
    let p = manager.saveMcp({
      name: "mcp",
      url: "https://example.com/mcp",
      enabled: false,
    });
    p = await manager.refresh(p.id);
    expect(p.enabled).toBe(false);
    manager.setEnabled(p.id, true);
    expect(() => manager.snapshot([p.id], true)).toThrow();
    const snap = manager.snapshot([p.id], false);
    manager.setEnabled(p.id, false);
    expect(() => manager.tools(snap, false)).toThrow();
  });
  it("只有已选择清单工具可调用，参数先校验再发请求", async () => {
    const { fetcher, requests } = mock();
    const { manager } = setup(fetcher);
    const p = manager.saveMcp({
      name: "mcp",
      url: "http://127.0.0.1/mcp",
      enabled: true,
    });
    await manager.refresh(p.id);
    const snap = manager.snapshot([p.id], true);
    const signal = new AbortController().signal;
    await expect(
      manager.call(snap, p.id, "unknown", {}, true, signal),
    ).rejects.toThrow();
    await expect(
      manager.call(snap, p.id, "note", { q: 1 }, true, signal),
    ).rejects.toThrow();
    expect(
      requests.filter((r) => r.request.method === "tools/call"),
    ).toHaveLength(0);
    expect(
      await manager.call(snap, p.id, "note", { q: "x" }, true, signal),
    ).toBe("result");
  });
  it("Schema拒绝额外字段/原型污染/错误值", () => {
    for (const value of [
      {},
      { q: "x", extra: true },
      { q: "x".repeat(21) },
      JSON.parse('{"q":"x","__proto__":{}}'),
    ])
      expect(() => validateToolArguments(tool.inputSchema, value)).toThrow();
  });
  it("预先取消不发送请求，服务端请求/错误/错id不被执行或透传", async () => {
    const abort = new AbortController();
    abort.abort();
    const { fetcher } = mock();
    await expect(
      new McpClient("http://127.0.0.1", "", fetcher).initialize(abort.signal),
    ).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
    for (const msg of [
      { jsonrpc: "2.0", id: 1, method: "sampling/createMessage", params: {} },
      { jsonrpc: "2.0", id: "bad", result: {} },
      { error: { message: "secret-token" } },
    ]) {
      const f = vi.fn(
        async () =>
          new Response(JSON.stringify(msg), {
            headers: { "Content-Type": "application/json" },
          }),
      ) as unknown as Fetcher;
      await expect(
        new McpClient("http://127.0.0.1", "", f).initialize(
          new AbortController().signal,
        ),
      ).rejects.not.toThrow("secret-token");
    }
  });
  it("刷新期间更改配置不会被旧网络结果覆盖", async () => {
    const { fetcher } = mock();
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const slow: Fetcher = async (u, i) => {
      await gate;
      return fetcher(u, i);
    };
    const { manager } = setup(slow);
    const p = manager.saveMcp({
      name: "old",
      url: "http://127.0.0.1/mcp",
      enabled: false,
    });
    const refreshing = manager.refresh(p.id);
    manager.saveMcp({
      id: p.id,
      name: "new",
      url: "http://127.0.0.1/new",
      enabled: false,
    });
    release();
    await expect(refreshing).rejects.toThrow();
    expect(manager.list().find((v) => v.id === p.id)?.name).toBe("new");
  });
  it("八语言插件文案均完整", () => {
    const keys = Object.keys(pluginLabels.en);
    for (const locale of LOCALES) {
      expect(Object.keys(pluginLabels[locale])).toEqual(keys);
      expect(
        Object.values(pluginLabels[locale]).every(
          (s) => typeof s === "string" && s.length > 0,
        ),
      ).toBe(true);
    }
  });
});
