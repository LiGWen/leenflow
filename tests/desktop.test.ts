import { describe, it, expect, vi } from "vitest";
import { checkRelease, newer } from "../electron/releases";
import {
  droppedText,
  libraryKey,
  removeLibrary,
  snapshot,
} from "../src/local-library";

describe("release checks", () => {
  it("compares strict versions numerically", () => {
    expect(newer("0.1.10", "0.1.9")).toBe(true);
    expect(newer("0.1.5", "0.1.6")).toBe(false);
    expect(newer("0.1.6", "0.1.6")).toBe(false);
    expect(() => newer("0.1.6-beta", "0.1.5")).toThrow();
  });
  it("uses the fixed endpoint, no redirects or credentials, returns a version only", async () => {
    const request = vi.fn(async () =>
      Response.json({
        tag_name: "v0.1.7",
        draft: false,
        prerelease: false,
        html_url: "https://example.com",
      }),
    );
    expect(await checkRelease("0.1.6", request)).toBe("0.1.7");
    expect(request).toHaveBeenCalledWith(
      "https://api.github.com/repos/LiGWen/leenflow/releases/latest",
      expect.objectContaining({ redirect: "error", credentials: "omit" }),
    );
  });
  it.each([
    { tag_name: "v0.1.7", draft: true },
    { tag_name: "v0.1.7", prerelease: true },
    { tag_name: "v1.2.3/other" },
  ])("rejects unpublished or malformed results", async (data) => {
    await expect(
      checkRelease("0.1.6", async () =>
        Response.json({ draft: false, prerelease: false, ...data }),
      ),
    ).rejects.toThrow();
  });
  it("bounds response size", async () => {
    await expect(
      checkRelease("0.1.6", async () => new Response("x".repeat(262145))),
    ).rejects.toThrow("too large");
  });
});
describe("local library", () => {
  it("only persists names and extracted text, subject to limits", () => {
    const doc = { name: "a.pdf", text: "ok", pdf: new Uint8Array([1, 2, 3]) };
    expect(JSON.parse(snapshot([doc]))).toEqual([
      { name: "a.pdf", text: "ok" },
    ]);
    expect(() => snapshot([doc, doc])).toThrow();
    expect(() => snapshot([{ ...doc, text: "x".repeat(500001) }])).toThrow();
  });
  it("clears only the deleted scope", () => {
    const keys = [
      libraryKey("a"),
      libraryKey("a", "a1"),
      libraryKey("b", "b1"),
      "lf.view",
    ];
    const storage = {
      get length() {
        return keys.length;
      },
      key: (i: number) => keys[i],
      removeItem: (k: string) => keys.splice(keys.indexOf(k), 1),
    } as unknown as Storage;
    removeLibrary("project", "a1", storage);
    expect(keys).toEqual([libraryKey("a"), libraryKey("b", "b1"), "lf.view"]);
    removeLibrary("workspace", "a", storage);
    expect(keys).toEqual([libraryKey("b", "b1"), "lf.view"]);
  });
  it("reads only supported text drops", async () => {
    expect(await droppedText(new File(["测试"], "a.txt"))).toEqual({
      name: "a.txt",
      text: "测试",
    });
    for (const name of ["a.exe", "a.pdf", ".env.txt", "secret.csv"])
      await expect(droppedText(new File(["x"], name))).rejects.toThrow();
    await expect(
      droppedText(new File([new Uint8Array([255])], "a.md")),
    ).rejects.toThrow();
  });
});
