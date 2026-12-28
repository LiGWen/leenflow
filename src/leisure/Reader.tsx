import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  BookOpen,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
} from "lucide-react";
import { leisureText } from "../../shared/leisure";
import type { Locale } from "../../shared/types";
import { maxBook, readPages } from "./files";
import { label, type Label } from "./labels";

type Book = ReturnType<typeof readPages> & { name: string };
export function Reader({
  locale,
  active,
}: {
  locale: Locale;
  active: boolean;
}) {
  const t = (key: Label) => label(locale, key);
  const input = useRef<HTMLInputElement>(null);
  const article = useRef<HTMLElement>(null);
  const loader = useRef<FileReader | null>(null);
  const [book, setBook] = useState<Book>();
  const [page, setPage] = useState(0);
  const [mark, setMark] = useState<{ page: number; top: number }>();
  const top = useRef(0);
  const [font, setFont] = useState(19);
  const [paper, setPaper] = useState(false);
  const [encoding, chooseEncoding] = useState("utf-8");
  const [loading, busy] = useState(false);
  const [error, report] = useState(false);
  useLayoutEffect(() => {
    if (article.current) article.current.scrollTop = top.current;
  }, [page, book, active]);
  useEffect(() => {
    if (!active) loader.current?.abort();
  }, [active]);
  function go(n: number, y = 0) {
    if (!book || n < 0 || n >= book.pages.length) return;
    top.current = y;
    setPage(n);
    if (n === page && article.current) article.current.scrollTop = y;
  }
  function load(file: File) {
    if (
      !/\.(txt|md|markdown)$/i.test(file.name) ||
      file.size > maxBook ||
      !file.size
    )
      return report(true);
    const reader = (loader.current = new FileReader());
    report(false);
    busy(true);
    reader.onload = () => {
      try {
        const result = readPages(reader.result as ArrayBuffer, encoding);
        top.current = 0;
        setBook({ ...result, name: file.name });
        setMark(undefined);
        setPage(0);
      } catch {
        report(true);
      }
    };
    reader.onerror = () => report(true);
    reader.onloadend = () => {
      busy(false);
      loader.current = null;
    };
    reader.readAsArrayBuffer(file);
  }
  const chapter = book?.chapters.filter((c) => c.page <= page).at(-1);
  return (
    <section className="rest-panel" hidden={!active}>
      <div className="rest-tools">
        <button
          className="rest-primary"
          disabled={loading}
          onClick={() => input.current?.click()}
        >
          <FolderOpen size={16} />
          {t("book")}
        </button>
        <input
          hidden
          type="file"
          accept=".txt,.md,.markdown"
          ref={input}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) load(file);
          }}
        />
        <select
          aria-label="UTF-8 / GB18030"
          value={encoding}
          disabled={loading}
          onChange={(e) => chooseEncoding(e.target.value)}
        >
          <option value="utf-8">UTF-8</option>
          <option value="gb18030">GB18030</option>
        </select>
        {loading ? (
          <button onClick={() => loader.current?.abort()}>
            {t("wait")} · {leisureText(locale, "cancel")}
          </button>
        ) : book ? (
          <>
            <select
              aria-label={t("contents")}
              value={chapter?.page ?? 0}
              onChange={(e) => go(Number(e.target.value))}
            >
              {book.chapters[0]?.page !== 0 && (
                <option value={0}>{t("start")}</option>
              )}
              {book.chapters.map((c) => (
                <option key={c.page} value={c.page}>
                  {c.title}
                </option>
              ))}
            </select>
            <select
              aria-label={t("font")}
              value={font}
              onChange={(e) => setFont(Number(e.target.value))}
            >
              {[15, 17, 19, 21, 24, 28, 32].map((n) => (
                <option key={n} value={n}>
                  {n}px
                </option>
              ))}
            </select>
            <button aria-pressed={paper} onClick={() => setPaper(!paper)}>
              {t("paper")}
            </button>
            <button
              onClick={() => {
                setBook(undefined);
                setMark(undefined);
                report(false);
              }}
            >
              {t("clear")}
            </button>
          </>
        ) : (
          <small>{t("local")}</small>
        )}
      </div>
      {error && <p role="alert">{t("badBook")}</p>}
      {book ? (
        <>
          <article
            ref={article}
            className="rest-book"
            data-paper={paper}
            tabIndex={0}
            aria-label={book.name}
            style={{ fontSize: font }}
            onScroll={(e) => {
              if (active) top.current = e.currentTarget.scrollTop;
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                go(page + (e.key === "ArrowLeft" ? -1 : 1));
              }
            }}
          >
            {book.pages[page]}
          </article>
          <div className="rest-tools">
            <small dir="auto">{book.name}</small>
            <button
              aria-label={leisureText(locale, "back")}
              disabled={!page}
              onClick={() => go(page - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            <input
              type="range"
              min={0}
              max={book.pages.length - 1}
              value={page}
              aria-label={t("page")}
              onChange={(e) => go(Number(e.target.value))}
            />
            <span>
              {page + 1} / {book.pages.length}
            </span>
            <button
              aria-label={leisureText(locale, "forward")}
              disabled={page === book.pages.length - 1}
              onClick={() => go(page + 1)}
            >
              <ChevronRight size={16} />
            </button>
            <button
              title={t("bookmark")}
              aria-label={t("bookmark")}
              onClick={() => setMark({ page, top: top.current })}
            >
              <Bookmark size={16} />
            </button>
            {mark && (
              <button onClick={() => go(mark.page, mark.top)}>
                {t("jump")} · {mark.page + 1}
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="rest-empty">
          <BookOpen size={46} />
          <h2>{t("reader")}</h2>
          <p>TXT · Markdown · ≤ 8 MB</p>
        </div>
      )}
    </section>
  );
}
