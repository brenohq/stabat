import { useState, type ReactNode } from "react";
import { GroupLessonShell } from "../components/group/GroupLessonShell";
import { useStationParam } from "../hooks/useStationParam";
import type { EarContext } from "../components/ear/types";
import { ChordStation } from "../components/ear/stations/ChordStation";
import { DroneStation } from "../components/ear/stations/DroneStation";
import { EchoStation } from "../components/ear/stations/EchoStation";
import { FindNoteStation } from "../components/ear/stations/FindNoteStation";
import { ImproStation } from "../components/ear/stations/ImproStation";
import { IntervalStation } from "../components/ear/stations/IntervalStation";
import { QualityStation } from "../components/ear/stations/QualityStation";
import { RhythmStation } from "../components/ear/stations/RhythmStation";
import { UpDownStation } from "../components/ear/stations/UpDownStation";
import type { EarLesson } from "../lib/studies/lessons";
import { STATIONS, type Station } from "../lib/studies/ear/stations";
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
 * /dinamicas/percepcao-em-grupo: as atividades do encontro presencial, feitas para uma TV com caixa
 * de som (letra grande, atalhos de teclado). ?atividade=<id> escolhe a atividade.
 */
export function EarLessonView({ lesson }: { lesson: EarLesson }) {
  const [station, go] = useStationParam(STATIONS);
  const ctx = useEarContext();
  return (
    <GroupLessonShell lesson={lesson} stations={STATIONS} station={station} onStation={go}>
      {body(station, ctx)}
    </GroupLessonShell>
  );
}
