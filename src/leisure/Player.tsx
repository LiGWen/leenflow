import { useEffect, useRef, useState } from "react";
import {
  ListMusic,
  FolderOpen,
  SkipBack,
  SkipForward,
  Trash2,
} from "lucide-react";
import type { Locale } from "../../shared/types";
import { leisureText } from "../../shared/leisure";
import { label, type Label } from "./labels";
import { mediaTypes, playable } from "./files";

export function Player({
  locale,
  active,
}: {
  locale: Locale;
  active: boolean;
}) {
  const t = (key: Label) => label(locale, key);
  const input = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [list, setList] = useState<File[]>([]);
  const [index, select] = useState(0);
  const [repeat, loop] = useState(false);
  const [rate, speed] = useState(1);
  const [error, report] = useState(false);
  const advance = useRef(false);
  const current = list[index];
  useEffect(() => {
    if (!current) return;
    const player = video.current!;
    const url = URL.createObjectURL(current);
    player.src = url;
    return () => {
      player.pause();
      player.removeAttribute("src");
      player.load();
      URL.revokeObjectURL(url);
    };
  }, [current]);
  useEffect(() => {
    if (!active) {
      advance.current = false;
      video.current?.pause();
    }
  }, [active]);
  useEffect(() => {
    if (video.current) video.current.playbackRate = rate;
  }, [rate, current]);
  function switchTo(i: number) {
    report(false);
    if (i === index) {
      void video.current?.play().catch(() => report(true));
      return;
    }
    advance.current = true;
    select(i);
  }
  return (
    <section hidden={!active} className="rest-panel">
      <div className="rest-tools">
        <button className="rest-primary" onClick={() => input.current?.click()}>
          <FolderOpen size={16} />
          {t("file")}
        </button>
        <input
          hidden
          type="file"
          ref={input}
          multiple
          accept={mediaTypes}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (!files.length) return;
            if (!playable(files)) return report(true);
            report(false);
            advance.current = false;
            select(0);
            setList(files);
          }}
        />
        <small>{t("local")}</small>
        {current && (
          <>
            <button
              disabled={index === 0}
              aria-label={leisureText(locale, "back")}
              onClick={() => switchTo(index - 1)}
            >
              <SkipBack size={15} />
            </button>
            <button
              disabled={index === list.length - 1}
              aria-label={leisureText(locale, "forward")}
              onClick={() => switchTo(index + 1)}
            >
              <SkipForward size={15} />
            </button>
            <select
              aria-label={t("speed")}
              value={rate}
              onChange={(e) => speed(Number(e.target.value))}
            >
              {[0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
            <button aria-pressed={repeat} onClick={() => loop(!repeat)}>
              {t("repeat")}
            </button>
            <button
              onClick={() => {
                setList([]);
                report(false);
                select(0);
              }}
            >
              <Trash2 size={14} />
              {t("clear")}
            </button>
          </>
        )}
      </div>
      {error && <p role="alert">{t("badMedia")}</p>}
      {current ? (
        <div className="rest-split">
          <div className="rest-screen">
            <video
              controls
              playsInline
              preload="metadata"
              ref={video}
              loop={repeat}
              disablePictureInPicture
              controlsList="nodownload noremoteplayback"
              aria-label={current.name}
              onError={() => report(true)}
              onPlay={(e) => {
                if (!active) e.currentTarget.pause();
              }}
              onLoadedMetadata={(e) => {
                e.currentTarget.playbackRate = rate;
                if (active && advance.current) {
                  advance.current = false;
                  void e.currentTarget.play().catch(() => report(true));
                }
              }}
              onEnded={() => {
                if (active && index + 1 < list.length) switchTo(index + 1);
              }}
            />
            <strong dir="auto">{current.name}</strong>
          </div>
          <div className="rest-queue">
            {list.map((file, i) => (
              <button
                key={i}
                aria-pressed={i === index}
                onClick={() => switchTo(i)}
              >
                <span>{i + 1}</span>
                <b dir="auto">{file.name}</b>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="rest-empty">
          <ListMusic size={46} />
          <h2>{t("player")}</h2>
          <p>MP4 · WebM · MP3 · WAV · OGG · FLAC</p>
        </div>
      )}
    </section>
  );
}
