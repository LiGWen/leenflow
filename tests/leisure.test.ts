import { describe, it, expect } from "vitest";
import { stockAddress, webAddress } from "../shared/leisure";
import { maxBook, playable, readPages } from "../src/leisure/files";

describe("isolated browsing destinations", () => {
  it.each([
    "http://example.com",
    "https://user:password@example.com",
    "https://@example.com",
    "https://example.com:8080",
    "https://127.1/",
    "https://[::1]/",
    "https://0x7f000001",
    "https://localhost",
    "https://foo.local/",
    "file:///book",
    "javascript:void(0)",
    "data:text/html,abc",
    "https://example.com\\@other.com",
    "https://example.com/\ntext",
    "https://example.com/" + "x".repeat(4096),
    null,
    {},
  ])("rejects %s", (raw) => {
    expect(webAddress(raw)).toBeNull();
  });
  it("permits standard HTTPS with search and fragments", () => {
    expect(webAddress("https://EXAMPLE.com/path?search=读书#abc")?.origin).toBe(
      "https://example.com",
    );
  });
  it.each([
    ["600519", "sh600519"],
    ["300750", "sz300750"],
    ["000001", "sz000001"],
    ["00700", "hk/00700"],
    [" aapl ", "quote/AAPL"],
    ["BRK-B", "quote/BRK-B"],
  ])("routes stock %s", (code, part) => {
    const url = stockAddress(code);
    expect(url).toContain(part);
    expect(webAddress(url)).toBeTruthy();
  });
  it.each(["", "/", "123", "123456", "A&?", "AAPL/../../", "887766"])(
    "rejects symbol %s",
    (v) => expect(stockAddress(v)).toBeNull(),
  );
});

describe("local leisure files", () => {
  const bytes = (s: string) =>
    new TextEncoder().encode(s).buffer as ArrayBuffer;
  it("keeps front matter, Unicode and heading boundaries", () => {
    const s =
      "前言\n第一章 见面\n" +
      "林".repeat(2992) +
      "🌿\nChapter 2 One\n# End\n正文";
    const book = readPages(bytes(s), "utf-8");
    expect(book.chapters.map((c) => c.title)).toEqual([
      "第一章 见面",
      "Chapter 2 One",
      "# End",
    ]);
    for (const c of book.chapters)
      expect(book.pages[c.page].startsWith(c.title)).toBe(true);
    expect(book.pages.join("")).toBe(s);
    expect(
      book.pages.every((p) => p.length <= 3000 && !/[\ud800-\udbff]$/.test(p)),
    ).toBe(true);
  });
  it("supports legacy simplified Chinese text", () => {
    expect(
      readPages(Uint8Array.from([0xd6, 0xd0, 0xce, 0xc4]).buffer, "gb18030")
        .pages[0],
    ).toBe("中文");
  });
  it("limits headings and handles uninterrupted lines", () => {
    expect(
      readPages(bytes("第1章\n".repeat(5000)), "utf-8").chapters,
    ).toHaveLength(2000);
    expect(
      readPages(bytes("s".repeat(9000)), "utf-8").pages.map((p) => p.length),
    ).toEqual([3000, 3000, 3000]);
  });
  it("rejects oversize, binary, malformed or empty text", () => {
    for (const value of [
      bytes("  "),
      bytes("x\x00a"),
      Uint8Array.from([255]).buffer,
      new ArrayBuffer(maxBook + 1),
    ])
      expect(() => readPages(value, "utf-8")).toThrow();
  });
  it("bounds the local playlist by extension, count and size", () => {
    const f = { name: "test.MP3", size: 1024 } as File;
    expect(playable([f])).toBe(true);
    expect(playable(Array(51).fill(f))).toBe(false);
    expect(playable([{ ...f, size: 5 * 1024 ** 3 } as File])).toBe(false);
    expect(playable([{ ...f, name: "test.mp3.html" } as File])).toBe(false);
  });
});
