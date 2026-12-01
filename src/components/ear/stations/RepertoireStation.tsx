import { useEffect, useRef, useState } from "react";
import { ActionBar, Field, Segmented, sheet } from "../controls";
import { colorOf } from "../../studies/chromaticLayout";
import { useEarDebug, useStationKeys } from "../../../hooks/useEarStation";
import { BANDA } from "../../../lib/collections";
import { assetUrl, fetchIndex, fetchMeta } from "../../../lib/data";
import { firstNote, type FirstNote } from "../../../lib/studies/ear/repertoire";
import type { ArrangementSummary, Part } from "../../../lib/types";

type Reveal =
  | { state: "hidden" }
  | { state: "loading" }
  | { state: "error" }
  | { state: "done"; parts: { part: Part; first: FirstNote | null }[] };

/**
 * Primeira nota: o começo de um arranjo do repertório (o áudio da banda toda) e, revelado, a 1ª
 * nota escrita de cada parte, lida do MusicXML publicado.
 */
export function RepertoireStation() {
  const [list, setList] = useState<ArrangementSummary[] | null>(null);
  const [id, setId] = useState("");
  const [seconds, setSeconds] = useState(15);
  const [playing, setPlaying] = useState(false);
  const [reveal, setReveal] = useState<Reveal>({ state: "hidden" });
  const player = useRef<HTMLAudioElement | null>(null);
  const timer = useRef<number | null>(null);
  const current = list?.find((a) => a.id === id);

  useEffect(() => {
    let live = true;
    fetchIndex(BANDA)
      .then((l) => {
        if (!live) return;
        const sorted = [...l].sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
        setList(sorted);
        setId((cur) => cur || sorted[0]?.id || "");
      })
      .catch(() => live && setList([]));
    return () => {
      live = false;
    };
  }, []);

  const stop = () => {
    player.current?.pause();
    player.current = null;
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setPlaying(false);
  };
  useEffect(
    () => () => {
      player.current?.pause();
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const play = () => {
    if (!current) return;
    stop();
    const audio = new Audio(assetUrl(BANDA, current, "audio/tutti.mp3"));
    player.current = audio;
    setPlaying(true);
    audio.addEventListener("ended", stop);
    void audio.play().catch(stop);
    timer.current = window.setTimeout(() => {
      // abaixa devagar em vez de cortar
      const fade = window.setInterval(() => {
        if (player.current !== audio || audio.volume < 0.08) {
          window.clearInterval(fade);
          if (player.current === audio) stop();
          return;
        }
        audio.volume = Math.max(0, audio.volume - 0.08);
      }, 60);
    }, seconds * 1000);
  };

  const show = async () => {
    if (!current) return;
    setReveal({ state: "loading" });
    try {
      const meta = await fetchMeta(BANDA, current.id);
      const parts = await Promise.all(
        meta.parts.map(async (part) => {
          const r = await fetch(assetUrl(BANDA, meta, `parts/${part.id}.musicxml`));
          if (!r.ok) throw new Error(part.id);
          return { part, first: firstNote(await r.text()) };
        }),
      );
      setReveal({ state: "done", parts });
    } catch {
      setReveal({ state: "error" });
    }
  };
  const choose = (next: string) => {
    stop();
    setId(next);
    setReveal({ state: "hidden" });
  };
  const advance = () => {
    if (reveal.state === "hidden") return void show();
    if (!list?.length) return;
    choose(list[(list.findIndex((a) => a.id === id) + 1) % list.length]!.id);
  };

  useStationKeys({ play: () => (playing ? stop() : play()), advance });
  useEarDebug("primeira-nota", () => ({
    arrangement: id,
    playing,
    revealed: reveal.state === "done",
    first:
      reveal.state === "done"
        ? reveal.parts.map((p) => ({ part: p.part.id, note: p.first?.note.id, measure: p.first?.measure }))
        : null,
  }));

  if (list && !list.length) return <p className="text-muted">O repertório não carregou.</p>;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <Field label="Arranjo">
          <select
            value={id}
            onChange={(e) => choose(e.target.value)}
            className="min-h-[40px] rounded-[10px] border border-line bg-surface px-3 text-[16px] text-ink"
            aria-label="Arranjo"
            data-testid="ear-arrangement"
          >
            {list?.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
        </Field>
        <Segmented
          label="Quanto tocar"
          value={seconds}
          options={[10, 15, 30].map((s) => ({ value: s, label: `${s} s` }))}
          onChange={setSeconds}
        />
      </div>
      <ActionBar
        playing={playing}
        onPlay={play}
        onStop={stop}
        playLabel="Tocar o começo"
        revealed={reveal.state !== "hidden"}
        onReveal={() => void show()}
        onNext={() => advance()}
        nextLabel="Próximo arranjo"
      />
      {reveal.state === "hidden" && (
        <div className={`${sheet} py-10 text-center font-display text-[40px] text-[#c9bfa9]`}>?</div>
      )}
      {reveal.state === "loading" && <p className="text-muted">Lendo as partes…</p>}
      {reveal.state === "error" && (
        <p className="text-muted">Não foi possível ler as partes deste arranjo.</p>
      )}
      {reveal.state === "done" && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" data-testid="first-notes">
          {reveal.parts.map(({ part, first }) => (
            <div
              key={part.id}
              className={`${sheet} flex flex-col items-center px-2 py-3 text-center`}
              data-testid="first-note"
              data-part={part.id}
            >
              <span className="text-[14px] font-semibold text-[#1f2a44]">{part.name}</span>
              {first ? (
                <>
                  <span
                    className="font-display text-[clamp(28px,2.8vw,40px)] leading-tight font-semibold"
                    style={{ color: colorOf(first.note.letter) }}
                  >
                    {first.note.name}
                  </span>
                  <span className="text-[13px] text-[#5b6070]">compasso {first.measure}</span>
                </>
              ) : (
                <span className="text-[14px] text-[#5b6070]">só pausas</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
