import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import sharp from "sharp";
const pkg = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);
describe("macOS 分发配置", () => {
  it("保留Windows并新增有架构区分的DMG和ZIP", () => {
    expect(pkg.build.win.target).toContain("nsis");
    expect(pkg.build.mac.target).toEqual(["dmg", "zip"]);
    expect(pkg.build.mac.artifactName).toContain("${arch}");
    expect(pkg.build.mac.icon).toBe("build/icon.icns");
    expect(pkg.scripts["dist:mac"]).toContain("--publish never");
    expect(pkg.scripts["dist:win"]).toContain("--publish never");
    expect(pkg.scripts["dist:mac"]).not.toContain("--x64");
  });
  it("macOS原生runner分别构建两个CPU版本并检查实际产物", () => {
    const workflow = readFileSync(
      new URL("../.github/workflows/macos.yml", import.meta.url),
      "utf8",
    );
    for (const text of [
      "macos-15-intel",
      "arch: x64",
      "arch: arm64",
      "npm run test:packaged:mac",
      "if-no-files-found: error",
      "contents: read",
      "shasum -a 256",
    ])
      expect(workflow).toContain(text);
    expect(workflow).not.toContain("contents: write");
  });
  it("ICNS结构合法且包含16到1024像素的PNG", async () => {
    const bytes = readFileSync(new URL("../build/icon.icns", import.meta.url));
    expect(bytes.toString("ascii", 0, 4)).toBe("icns");
    expect(bytes.readUInt32BE(4)).toBe(bytes.length);
    const expected: Record<string, number> = {
      icp4: 16,
      icp5: 32,
      icp6: 64,
      ic07: 128,
      ic08: 256,
      ic09: 512,
      ic10: 1024,
    };
    let cursor = 8;
    const seen: string[] = [];
    while (cursor < bytes.length) {
      const type = bytes.toString("ascii", cursor, cursor + 4);
      const size = bytes.readUInt32BE(cursor + 4);
      expect(size).toBeGreaterThan(8);
      expect(cursor + size).toBeLessThanOrEqual(bytes.length);
      const image = await sharp(
        bytes.subarray(cursor + 8, cursor + size),
      ).metadata();
      expect(image.format).toBe("png");
      expect(image.width).toBe(expected[type]);
      expect(image.height).toBe(expected[type]);
      seen.push(type);
      cursor += size;
    }
    expect(cursor).toBe(bytes.length);
    expect(seen.sort()).toEqual(Object.keys(expected).sort());
  });
});
