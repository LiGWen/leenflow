import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import MessageOutput, { splitOutput } from "../src/MessageOutput";
import { dictionaries, translate } from "../src/i18n";
import { LOCALES } from "../shared/types";

describe("输出摘要和文件卡片", () => {
  it("摘要与完整生成内容分离，并保留文件名", () => {
    const parts = splitOutput(
      "修改摘要：新增配置。\n\n```typescript filename=src/config.ts\nexport const value = 1;\n```\n\n运行前请核查。",
    );
    expect(parts.map((p) => p.kind)).toEqual([
      "markdown",
      "artifact",
      "markdown",
    ]);
    expect(parts[1].name).toBe("src/config.ts");
    expect(parts[1].content).toBe("export const value = 1;");
    expect(
      parts
        .filter((p) => p.kind === "markdown")
        .map((p) => p.content)
        .join(""),
    ).not.toContain("export const");
  });
  it("尚未结束的流式代码块也进入折叠卡片", () => {
    const parts = splitOutput(
      "摘要\n```html filename=index.html\n<div>partial",
    );
    expect(parts[1].kind).toBe("artifact");
    expect(parts[1].content).toBe("<div>partial");
  });
  it("支持波浪围栏与更长围栏，代码中的短围栏不提前闭合", () => {
    const parts = splitOutput(
      "~~~~markdown filename=guide.md\n```ts\nlet x=1;\n```\n~~~~",
    );
    expect(parts).toHaveLength(1);
    expect(parts[0].content).toContain("```ts");
  });
  it("服务端渲染默认折叠且不执行原始HTML、不加载图片或任意外链", () => {
    const html = renderToStaticMarkup(
      createElement(MessageOutput, {
        text: '<script>alert(1)</script>\n<img src="https://bad.example/a" onerror="alert(1)">\n\n![remote](https://bad.example/image.png)\n\n[unsafe](javascript:alert(1))\n\n```js filename=a.js\nalert(1)\n```',
        locale: "en",
        onNotice: () => {},
        onError: () => {},
      }),
    );
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("href=");
    expect(html).not.toContain(" open=");
    expect(html).toContain("<details>");
    expect(html).toContain("No project files have been changed.");
  });
});
describe("国际化资源", () => {
  it.each(LOCALES)("%s 的界面资源有完整键集合", (locale) => {
    expect(Object.keys(dictionaries[locale]).sort()).toEqual(
      Object.keys(dictionaries.en).sort(),
    );
    expect(
      Object.values(dictionaries[locale]).every(
        (v) => typeof v === "string" && v.length > 0,
      ),
    ).toBe(true);
  });
  it("主要界面与隐私提示均随语言变化", () => {
    for (const locale of LOCALES.filter((l) => l !== "en")) {
      expect(translate(locale, "settings")).not.toBe("Settings");
      expect(translate(locale, "contextNotice")).not.toBe(
        translate("en", "contextNotice"),
      );
      expect(translate(locale, "security")).not.toBe(
        translate("en", "security"),
      );
    }
  });
});
