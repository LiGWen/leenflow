import { access } from "node:fs/promises";
import { delimiter, join } from "node:path";
import type { DiscoveryItem } from "../shared/types";
import type { Fetcher } from "./providers";

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function probeService(
  id: string,
  name: string,
  baseUrl: string,
  path: string,
  fetcher: Fetcher,
): Promise<DiscoveryItem> {
  try {
    const response = await fetcher(`${baseUrl}${path}`, {
      signal: AbortSignal.timeout(2500),
      redirect: "error",
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error("Service unavailable");
    }
    const reader = response.body?.getReader();
    if (!reader) throw new Error("Empty response");
    let text = "";
    const decoder = new TextDecoder();
    try {
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        text += decoder.decode(chunk.value, { stream: true });
        if (text.length > 1_000_000) throw new Error("Response too large");
      }
    } finally {
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
    const json = JSON.parse(text + decoder.decode());
    const models: unknown =
      id === "ollama"
        ? json.models?.map((m: { name: string }) => m.name)
        : json.data?.map((m: { id: string }) => m.id);
    if (!Array.isArray(models) || !models.every((m) => typeof m === "string"))
      throw new Error("Invalid model list");
    return {
      id,
      name,
      category: "local-service",
      status: "connected",
      detail: models.length
        ? `本机服务可连接，发现 ${models.length} 个模型。导入后才会用于任务。`
        : "服务可连接，尚无已加载或已下载的模型。",
      baseUrl: `${baseUrl}/v1`,
      models: models.slice(0, 100),
    };
  } catch {
    return {
      id,
      name,
      category: "local-service",
      status: "unavailable",
      detail:
        "默认本机端口未发现可用服务。这不代表软件未安装；请启动服务，或手动配置自定义端口。",
      baseUrl: `${baseUrl}/v1`,
      models: [],
    };
  }
}

export async function discoverLocal(
  fetcher: Fetcher = fetch,
): Promise<DiscoveryItem[]> {
  const servicePromise = Promise.all([
    probeService(
      "ollama",
      "Ollama",
      "http://127.0.0.1:11434",
      "/api/tags",
      fetcher,
    ),
    probeService(
      "lm-studio",
      "LM Studio",
      "http://127.0.0.1:1234",
      "/v1/models",
      fetcher,
    ),
  ]);
  const pathDirs = (process.env.PATH ?? "")
    .split(delimiter)
    .filter(Boolean)
    .slice(0, 120);
  const local = process.env.LOCALAPPDATA ?? "";
  const appData = process.env.APPDATA ?? "";
  const specs = [
    {
      id: "claude-cli",
      name: "Claude Code",
      executable: "claude",
      extras: [
        join(process.env.USERPROFILE ?? "", ".local", "bin", "claude.exe"),
      ],
    },
    { id: "codex-cli", name: "Codex CLI", executable: "codex", extras: [] },
    { id: "gemini-cli", name: "Gemini CLI", executable: "gemini", extras: [] },
    {
      id: "cursor-cli",
      name: "Cursor",
      executable: "cursor",
      extras: [join(local, "Programs", "cursor", "Cursor.exe")],
    },
    {
      id: "ollama-cli",
      name: "Ollama 命令行",
      executable: "ollama",
      extras: [join(local, "Programs", "Ollama", "ollama.exe")],
    },
  ];
  const tools = await Promise.all(
    specs.map(async (spec): Promise<DiscoveryItem> => {
      const dirs = [...pathDirs, join(appData, "npm")];
      const suffixes =
        process.platform === "win32" ? [".exe", ".cmd", ".bat", ""] : [""];
      const paths = [
        ...spec.extras,
        ...dirs.flatMap((dir) =>
          suffixes.map((suffix) => join(dir, `${spec.executable}${suffix}`)),
        ),
      ];
      const found = (await Promise.all(paths.map(exists))).some(Boolean);
      return {
        id: spec.id,
        name: spec.name,
        category: "cli",
        status: found ? "detected" : "unavailable",
        models: [],
        detail: found
          ? "发现启动文件，仅表示可能已安装；此版本不会执行它，也不会读取登录信息或调用其模型。"
          : "在 PATH 和已支持的常见位置未发现启动文件。",
      };
    }),
  );
  return [...(await servicePromise), ...tools];
}
