import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  Boxes,
  CircleDot,
  Gamepad2,
  RotateCcw,
  Sparkles,
  Undo2,
  X,
} from "lucide-react";
import type { Locale } from "../../shared/types";
import { gameText } from "./labels";
import { size, position, reply } from "./gomoku";
import {
  advance,
  cells,
  landing,
  roll,
  startDrop,
  width,
  type Action,
} from "./drops";
import { room, rooms, solved, walk, type Direction } from "./crates";
import { leisureText } from "../../shared/leisure";
import { Leisure, type Section, sections } from "../leisure/Leisure";
import { label } from "../leisure/labels";
import "./games.css";
import "../leisure/leisure.css";

const tabs = { five: CircleDot, gems: Sparkles, boxes: Boxes };
type Game = keyof typeof tabs;
type Text = (key: Parameters<typeof gameText>[1]) => string;
const directions = {
  ArrowLeft: "left",
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowRight: "right",
} as const;
const symbols = { left: "←", right: "→", up: "↑", down: "↓" };
function direction(e: KeyboardEvent) {
  return directions[e.key as keyof typeof directions];
}

export default function Arcade({
  locale,
  open,
  onClose,
}: {
  locale: Locale;
  open: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [section, setSection] = useState<Section>("browse");
  const gaming = section === "games";
  const [game, setGame] = useState<Game>("five");
  const [moves, setMoves] = useState<number[]>([]);
  const [cpu, setCpu] = useState(true);
  const [cursor, setCursor] = useState(112);
  const [level, setLevel] = useState(0);
  const [path, setPath] = useState(() => [room(0).initial]);
  const [drop, setDrop] = useState(startDrop);
  const [playing, setPlaying] = useState(false);
  const t: Text = (key) => gameText(locale, key);
  const five = position(moves);
  const puzzle = room(level);
  const cargo = path.at(-1)!;
  const won = solved(puzzle.targets, cargo);
  const running = open && gaming && game === "gems" && playing && !drop.over;
  const ghost = cells(landing(drop)).map(([x, y]) => x + y * width);
  const active = cells(drop).map(([x, y]) => x + y * width);

  useEffect(() => {
    const el = dialog.current!;
    if (open) el.showModal();
    else el.close();
  }, [open]);
  function close() {
    setPlaying(false);
    onClose();
  }
  function move(action: Action) {
    const next = roll();
    setDrop((prev) => advance(prev, action, next));
  }
  const delay = Math.max(220, 820 - 55 * Math.floor(drop.placed / 8));
  useEffect(() => {
    if (!running) return;
    const pause = () => setPlaying(false);
    const timer = setInterval(() => move("down"), delay);
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", pause);
    return () => {
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", pause);
      clearInterval(timer);
    };
  }, [running, delay]);
  function place(p: number) {
    if (five.winner || five.board[p]) return;
    const next = [...moves, p];
    const result = position(next);
    if (cpu && !result.winner) next.push(reply(result.board));
    setCursor(p);
    setMoves(next);
  }
  function push(dir: Direction) {
    if (won) return;
    const next = walk(puzzle, cargo, dir);
    if (next !== cargo) setPath([...path.slice(-999), next]);
  }
  function load(i: number) {
    setLevel(i);
    setPath([room(i).initial]);
  }
  function key(e: KeyboardEvent<HTMLDialogElement>) {
    if (
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.nativeEvent.isComposing ||
      e.target instanceof HTMLSelectElement
    )
      return;
    const dir = direction(e);
    if (game === "boxes" && dir) {
      e.preventDefault();
      push(dir);
    }
    if (game === "gems") {
      if (e.key.toLowerCase() === "p" && !e.repeat && !drop.over)
        setPlaying(!playing);
      if (!running) return;
      if (dir) {
        e.preventDefault();
        move(dir === "up" ? "rotate" : dir);
      }
      if (
        e.key === " " &&
        e.target instanceof HTMLElement &&
        e.target.closest(".star-field")
      ) {
        e.preventDefault();
        if (!e.repeat) move("drop");
      }
    }
    if (
      game === "five" &&
      dir &&
      e.target instanceof HTMLElement &&
      e.target.closest(".five-board")
    ) {
      e.preventDefault();
      const next = cursor + { up: -size, down: size, left: -1, right: 1 }[dir];
      if (
        next < 0 ||
        next >= size * size ||
        Math.abs((next % size) - (cursor % size)) > 1
      )
        return;
      setCursor(next);
      dialog.current
        ?.querySelector<HTMLElement>(`[data-point="${next}"]`)
        ?.focus();
    }
  }
  function play() {
    if (drop.over) setDrop(startDrop());
    setPlaying(!running);
    if (!running)
      dialog.current?.querySelector<HTMLElement>(".star-field")?.focus();
  }
  return (
    <dialog
      ref={dialog}
      className="arcade"
      aria-label={leisureText(locale, "leisure")}
      onKeyDown={gaming ? key : undefined}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <strong>
          <Gamepad2 size={20} />
          {leisureText(locale, "leisure")}
        </strong>
        <div>
          {(Object.keys(sections) as Section[]).map((id) => {
            const Icon = sections[id];
            return (
              <button
                key={id}
                data-section={id}
                aria-pressed={section === id}
                onClick={() => {
                  setPlaying(false);
                  setSection(id);
                }}
              >
                <Icon size={16} />
                {id === "games"
                  ? t("games")
                  : id === "browse"
                    ? leisureText(locale, "browse")
                    : label(locale, id)}
              </button>
            );
          })}
        </div>
        <button onClick={close} title="Esc">
          <X size={16} />
          {t("exit")}
        </button>
      </header>
      <Leisure locale={locale} active={open ? section : null} />
      {gaming && (
        <header className="game-list">
          <div>
            {(Object.keys(tabs) as Game[]).map((id) => {
              const Icon = tabs[id];
              return (
                <button
                  key={id}
                  data-game={id}
                  aria-pressed={game === id}
                  onClick={() => {
                    if (id !== game) {
                      setGame(id);
                      setPlaying(false);
                    }
                  }}
                >
                  <Icon size={16} />
                  {t(id)}
                </button>
              );
            })}
          </div>
        </header>
      )}
      {open && gaming && game === "five" && (
        <div className="play-area">
          <div className="five-board" role="group" aria-label={t("five")}>
            {five.board.map((stone, i) => (
              <button
                key={i}
                data-point={i}
                data-stone={stone}
                tabIndex={cursor === i ? 0 : -1}
                aria-label={`${String.fromCharCode(65 + (i % size))}${1 + Math.floor(i / size)} ${["", "●", "○"][stone]}`}
                className={
                  five.line.includes(i)
                    ? "winning"
                    : moves.at(-1) === i
                      ? "last"
                      : ""
                }
                onFocus={() => setCursor(i)}
                onClick={() => place(i)}
              />
            ))}
          </div>
          <aside>
            <h2 role="status">
              {t(
                five.winner === 3
                  ? "draw"
                  : five.winner === 1
                    ? "blackWin"
                    : five.winner === 2
                      ? "whiteWin"
                      : moves.length % 2
                        ? "white"
                        : "black",
              )}
            </h2>
            <p>{t("rules")}</p>
            <div className="game-choice">
              {[true, false].map((bot) => (
                <button
                  key={String(bot)}
                  aria-pressed={cpu === bot}
                  onClick={() => {
                    if (bot !== cpu) {
                      setCpu(bot);
                      setMoves([]);
                    }
                  }}
                >
                  {t(bot ? "cpu" : "two")}
                </button>
              ))}
            </div>
            <small>
              {t("moves")} · {moves.length}
            </small>
            <button
              disabled={!moves.length}
              onClick={() =>
                setMoves(
                  moves.slice(0, cpu && moves.length % 2 === 0 ? -2 : -1),
                )
              }
            >
              <Undo2 size={16} />
              {t("undo")}
            </button>
            <button
              onClick={() => {
                setMoves([]);
                setCursor(112);
              }}
            >
              <RotateCcw size={16} />
              {t("reset")}
            </button>
          </aside>
        </div>
      )}
      {open && gaming && game === "boxes" && (
        <div className="play-area">
          <div
            className="cargo-board"
            style={{ gridTemplateColumns: `repeat(${puzzle.columns},1fr)` }}
          >
            {Array.from(puzzle.map, (c, i) => (
              <div
                key={i}
                className={`${c === "#" ? "wall" : ""} ${c === "." ? "dock" : ""}`}
              >
                {cargo.player === i ? (
                  <i className="courier" />
                ) : cargo.boxes.includes(i) ? (
                  <i className="crate">{c === "." ? "✓" : "×"}</i>
                ) : null}
              </div>
            ))}
          </div>
          <aside>
            <h2 role="status">
              {won ? t("win") : `${t("level")} ${level + 1} / ${rooms.length}`}
            </h2>
            <p>{t("boxRules")}</p>
            <div className="game-choice levels">
              {rooms.map((_, i) => (
                <button
                  key={i}
                  aria-pressed={i === level}
                  onClick={() => {
                    if (i !== level) load(i);
                  }}
                >
                  {i + 1}
                </button>
              ))}
            </div>
            <small>
              {t("moves")} · {path.length - 1}
            </small>
            {won && level + 1 < rooms.length ? (
              <button className="primary" onClick={() => load(level + 1)}>
                {t("next")}
              </button>
            ) : (
              <div className="game-choice">
                {(["left", "up", "down", "right"] as Direction[]).map((d) => (
                  <button key={d} aria-label={t(d)} onClick={() => push(d)}>
                    {symbols[d]}
                  </button>
                ))}
              </div>
            )}
            <div className="game-choice">
              <button
                disabled={path.length === 1}
                onClick={() => setPath(path.slice(0, -1))}
              >
                {t("undo")}
              </button>
              <button onClick={() => load(level)}>{t("reset")}</button>
            </div>
          </aside>
        </div>
      )}
      {open && gaming && game === "gems" && (
        <div className="play-area">
          <div
            className="star-field"
            tabIndex={0}
            aria-label={t("gems")}
            role="group"
          >
            {drop.grid.map((v, i) => (
              <i
                key={i}
                className={!drop.over && ghost.includes(i) ? "ghost" : ""}
                data-gem={
                  v || (!drop.over && drop.gems[active.indexOf(i)]) || 0
                }
              />
            ))}
            {!running && (
              <div>
                <button className="primary" onClick={play}>
                  {t(
                    drop.over
                      ? "reset"
                      : drop.y || drop.placed
                        ? "resume"
                        : "start",
                  )}
                </button>
              </div>
            )}
          </div>
          <aside>
            <h2 role="status">
              {drop.over ? `${t("over")} · ` : ""}
              {t("score")} {drop.score}
            </h2>
            <div className="next-gems">
              {t("upcoming")} <i data-gem={drop.next[0]} />
              <i data-gem={drop.next[1]} /> · {t("chain")} ×{drop.chain}
            </div>
            <p>{t("starRules")}</p>
            <div className="game-choice">
              {(["left", "rotate", "down", "right"] as const).map((a) => (
                <button
                  key={a}
                  title={t(a)}
                  aria-label={t(a)}
                  disabled={!running}
                  onClick={() => move(a)}
                >
                  {a === "rotate" ? "↻" : symbols[a]}
                </button>
              ))}
            </div>
            <button disabled={!running} onClick={() => move("drop")}>
              {t("drop")} ␣
            </button>
            <button onClick={play} disabled={drop.over}>
              {t(running ? "pause" : "resume")} · P
            </button>
            <button
              onClick={() => {
                setPlaying(false);
                setDrop(startDrop());
              }}
            >
              <RotateCcw size={16} />
              {t("reset")}
            </button>
          </aside>
        </div>
      )}
    </dialog>
  );
}
