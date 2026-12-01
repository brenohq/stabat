import { useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { TopBar } from "../components/TopBar";
import { Button, Card } from "../components/ui";
import { BackIcon } from "../components/icons";
import type { EarContext } from "../components/ear/types";
import { ChordStation } from "../components/ear/stations/ChordStation";
import { DroneStation } from "../components/ear/stations/DroneStation";
import { EchoStation } from "../components/ear/stations/EchoStation";
import { FindNoteStation } from "../components/ear/stations/FindNoteStation";
import { ImproStation } from "../components/ear/stations/ImproStation";
import { IntervalStation } from "../components/ear/stations/IntervalStation";
import { QualityStation } from "../components/ear/stations/QualityStation";
import { RepertoireStation } from "../components/ear/stations/RepertoireStation";
import { RhythmStation } from "../components/ear/stations/RhythmStation";
import { UpDownStation } from "../components/ear/stations/UpDownStation";
import { usePageView } from "../hooks/usePageView";
import type { EarLesson } from "../lib/studies/lessons";
import { STATIONS, stationById, type Station } from "../lib/studies/ear/stations";
import { CONCERT_KEYS, DEFAULT_KEY, type ConcertKey } from "../lib/studies/ear/transposition";
import { prefs } from "../lib/storage";

function body(station: Station, ctx: EarContext): ReactNode {
  switch (station.id) {
    case "bordao":
      return <DroneStation ctx={ctx} />;
    case "sobe-desce":
      return <UpDownStation />;
    case "achar-a-nota":
      return <FindNoteStation ctx={ctx} />;
    case "eco":
      return <EchoStation ctx={ctx} />;
    case "acorde":
      return <ChordStation ctx={ctx} />;
    case "maior-menor":
      return <QualityStation />;
    case "intervalos":
      return <IntervalStation />;
    case "ritmo":
      return <RhythmStation ctx={ctx} />;
    case "primeira-nota":
      return <RepertoireStation />;
    default:
      return <ImproStation ctx={ctx} />;
  }
}

/** o tom, o andamento e o metrônomo valem para o encontro inteiro (tom e andamento lembrados) */
function useEarContext(): EarContext {
  const [concertKey, setKey] = useState<ConcertKey>(() => {
    const saved = prefs.get<string>("studies.ear.key", DEFAULT_KEY);
    return (CONCERT_KEYS as readonly string[]).includes(saved) ? (saved as ConcertKey) : DEFAULT_KEY;
  });
  const [bpm, setBpmState] = useState(() => prefs.get<number>("studies.ear.bpm", 70));
  const [metronome, setMetronome] = useState(true);
  return {
    concertKey,
    setConcertKey: (k) => {
      setKey(k);
      prefs.set("studies.ear.key", k);
    },
    bpm,
    setBpm: (v) => {
      setBpmState(v);
      prefs.set("studies.ear.bpm", v);
    },
    metronome,
    setMetronome,
  };
}

/**
 * /estudos/percepcao-em-grupo: as atividades do encontro presencial, feitas para uma TV com caixa
 * de som (letra grande, atalhos de teclado). ?atividade=<id> escolhe a atividade.
 */
export function EarLessonView({ lesson }: { lesson: EarLesson }) {
  usePageView(`stabat · ${lesson.title}`);
  const [params, setParams] = useSearchParams();
  const station = stationById(params.get("atividade"));
  const index = STATIONS.indexOf(station);
  const ctx = useEarContext();
  const go = (s: Station) => setParams(s === STATIONS[0] ? {} : { atividade: s.id }, { replace: true });
  const prev = STATIONS[index - 1];
  const next = STATIONS[index + 1];
  const fullscreen = () =>
    document.fullscreenElement
      ? void document.exitFullscreen()
      : void document.documentElement.requestFullscreen?.().catch(() => {});

  return (
    <>
      <TopBar
        crumbs={
          <>
            <Link to="/estudos">Estudos</Link> › {lesson.title}
          </>
        }
      />
      <div className="bg-navy px-4 pt-3 pb-[58px] text-[#f3eee4]">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-end gap-4 px-4">
          <div className="min-w-0 flex-1">
            <Link
              to="/estudos"
              className="mb-2 inline-flex items-center gap-1 text-[13px] no-underline opacity-75 hover:opacity-100 sm:hidden"
            >
              <BackIcon className="size-3.5" /> Estudos
            </Link>
            <h1 className="text-[clamp(24px,4vw,32px)]">{lesson.title}</h1>
            <p className="mt-1 max-w-[760px] text-[15px] opacity-75">{lesson.summary}</p>
          </div>
          <button
            type="button"
            onClick={fullscreen}
            className="hidden rounded-[10px] border border-[rgb(243_238_228/.35)] px-3 py-1.5 text-sm hover:border-[#f3eee4] lg:block"
          >
            Tela cheia
          </button>
        </div>
      </div>
      <main className="mx-auto -mt-12 mb-16 max-w-[1400px] px-4">
        <Card className="flex flex-col gap-4 p-4 sm:px-6 sm:py-5">
          <nav aria-label="Atividades">
            <ol className="flex flex-wrap gap-1.5">
              {STATIONS.map((s, i) => (
                <li key={s.id}>
                  <Button
                    on={s === station}
                    aria-current={s === station ? "step" : undefined}
                    onClick={() => go(s)}
                    className="!text-[14px]"
                    data-testid="ear-station"
                    data-station={s.id}
                  >
                    <span className="tabular-nums opacity-60">{i + 1}</span> {s.title}
                  </Button>
                </li>
              ))}
            </ol>
          </nav>
          <header className="flex flex-col gap-1 border-t border-line pt-3">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <h2 className="text-[clamp(26px,3vw,38px)] leading-tight" data-testid="ear-title">
                <span className="text-muted tabular-nums">{index + 1}.</span> {station.title}
              </h2>
              <p className="text-[clamp(16px,1.5vw,19px)]">{station.summary}</p>
            </div>
            <p className="max-w-[1000px] text-[14px] text-muted">
              <strong className="font-semibold text-ink">Como conduzir:</strong> {station.howTo}
            </p>
          </header>
          <div key={station.id}>{body(station, ctx)}</div>
          <footer className="flex flex-wrap justify-between gap-2 border-t border-line pt-4">
            {prev ? (
              <Button onClick={() => go(prev)}>
                <BackIcon /> {prev.title}
              </Button>
            ) : (
              <span />
            )}
            {next && (
              <Button onClick={() => go(next)} data-testid="ear-next-station">
                {next.title} <BackIcon className="rotate-180" />
              </Button>
            )}
          </footer>
        </Card>
      </main>
    </>
  );
}
