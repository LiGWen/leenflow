import { useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Clapperboard,
  Gamepad2,
  Globe2,
  Newspaper,
  PlaySquare,
  TrendingUp,
} from "lucide-react";
import type { Locale } from "../../shared/types";
import { leisureText, stockAddress, webAddress } from "../../shared/leisure";
import { label } from "./labels";
import { Reader } from "./Reader";
import { Player } from "./Player";

export const sections = {
  browse: Globe2,
  player: PlaySquare,
  reader: BookOpen,
  games: Gamepad2,
};
export type Section = keyof typeof sections;
const sites = {
  news: [
    ["新华网", "https://www.news.cn/"],
    ["澎湃新闻", "https://www.thepaper.cn/"],
    ["BBC News", "https://www.bbc.com/news"],
    ["AP News", "https://apnews.com/"],
  ],
  video: [
    ["哔哩哔哩", "https://www.bilibili.com/"],
    ["抖音", "https://www.douyin.com/"],
    ["YouTube", "https://www.youtube.com/"],
    ["Vimeo", "https://vimeo.com/"],
  ],
  stocks: [
    ["东方财富", "https://quote.eastmoney.com/"],
    ["新浪财经", "https://finance.sina.com.cn/"],
    ["Yahoo Finance", "https://finance.yahoo.com/"],
    ["TradingView", "https://www.tradingview.com/"],
  ],
} as const;
const icons = { news: Newspaper, video: Clapperboard, stocks: TrendingUp };
export function Leisure({
  locale,
  active,
}: {
  locale: Locale;
  active: Section | null;
}) {
  const [url, setUrl] = useState("");
  const [symbol, setSymbol] = useState("");
  const [error, setError] = useState("");
  const [waiting, busy] = useState(false);
  const t = (key: Parameters<typeof leisureText>[1]) =>
    leisureText(locale, key);
  async function visit(raw: string) {
    if (waiting) return;
    const target = webAddress(raw);
    if (!target) return setError(t("invalid"));
    busy(true);
    setError("");
    try {
      if (!window.leenflow) throw Error();
      await window.leenflow.visitSite(target.href);
    } catch {
      setError(t("blocked"));
    } finally {
      busy(false);
    }
  }
  return (
    <>
      <section className="rest-panel" hidden={active !== "browse"}>
        <form
          className="rest-address"
          onSubmit={(e) => {
            e.preventDefault();
            const value = url.trim();
            void visit(value.includes("://") ? value : `https://${value}`);
          }}
        >
          <Globe2 size={18} />
          <input
            aria-label={t("browse")}
            value={url}
            type="text"
            maxLength={4096}
            autoComplete="off"
            spellCheck={false}
            placeholder="https://"
            onChange={(e) => setUrl(e.target.value)}
          />
          <button className="rest-primary" disabled={waiting || !url.trim()}>
            {t("open")}
            <ArrowUpRight size={16} />
          </button>
        </form>
        <small>{label(locale, "webHint")}</small>
        {error && <p role="alert">{error}</p>}
        {(Object.keys(sites) as Array<keyof typeof sites>).map((group) => {
          const Icon = icons[group];
          return (
            <div className="rest-sites" key={group}>
              <h3>
                <Icon size={16} />
                {label(locale, group)}
              </h3>
              <div>
                {sites[group].map(([name, link]) => (
                  <button
                    key={name}
                    title={link}
                    disabled={waiting}
                    onClick={() => visit(link)}
                  >
                    <span>
                      {name}
                      <ArrowUpRight size={14} />
                    </span>
                    <small>
                      {new URL(link).hostname.replace(/^www\./, "")}
                    </small>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        <form
          className="rest-address"
          onSubmit={(e) => {
            e.preventDefault();
            const link = stockAddress(symbol);
            if (link) void visit(link);
            else setError(label(locale, "symbol") + " · 600519 / 00700 / AAPL");
          }}
        >
          <TrendingUp size={18} />
          <input
            aria-label={label(locale, "symbol")}
            maxLength={12}
            autoComplete="off"
            value={symbol}
            placeholder={`${label(locale, "symbol")} · 600519 / 00700 / AAPL`}
            onChange={(e) => setSymbol(e.target.value)}
          />
          <button disabled={waiting || !symbol.trim()}>
            {label(locale, "stocks")}
            <ArrowUpRight size={15} />
          </button>
        </form>
        <small>{label(locale, "marketHint")}</small>
      </section>
      <Player locale={locale} active={active === "player"} />
      <Reader locale={locale} active={active === "reader"} />
    </>
  );
}
