import { useEffect, useMemo, useState } from "react";
import { GroupLessonShell } from "../components/group/GroupLessonShell";
import { useStationParam } from "../hooks/useStationParam";
import { ActionBar, Field, Segmented, TempoControls, sheet } from "../components/ear/controls";
import { Caption } from "../components/ear/Caption";
import { PhraseStaff } from "../components/sectional/PhraseStaff";
import { StudyInstrumentPicker } from "../components/studies/StudyInstrumentPicker";
import { Button } from "../components/ui";
import { countInClicks } from "../audio/sequence";
import { playWind, timbreOf } from "../audio/wind";
import { exposeDebug } from "../debug";
import { useCaptions, useStationKeys } from "../hooks/useEarStation";
import { useSequence } from "../hooks/useSequence";
import { initialStudyInstrument } from "../hooks/useStudyInstrument";
import { studyInstrumentById, type StudyInstrument } from "../lib/fingering/instruments";
import type { SectionalLesson } from "../lib/studies/lessons";
import { CONCERT_KEYS, DEFAULT_KEY, keyName, type ConcertKey } from "../lib/studies/ear/transposition";
import { beatsOf, perform, type Phrase } from "../lib/studies/sectional/phrase";
import {
  STATIONS,
  defaultChoice,
  writtenKeyName,
  writtenNotes,
  type SectionalStation,
} from "../lib/studies/sectional/stations";
import { prefs } from "../lib/storage";

/** o que vale para o ensaio inteiro: o naipe, o tom, o andamento, o metrônomo e os nomes (lembrados) */
function useSectionalContext() {
  const [inst, setInst] = useState<StudyInstrument>(
    () => studyInstrumentById(prefs.get<string | null>("dinamicas.naipe", null)) ?? initialStudyInstrument(),
  );
  const [key, setKey] = useState<ConcertKey>(() => {
    const saved = prefs.get<string>("dinamicas.naipes.key", DEFAULT_KEY);
    return (CONCERT_KEYS as readonly string[]).includes(saved) ? (saved as ConcertKey) : DEFAULT_KEY;
  });
  const [bpm, setBpm] = useState(() => prefs.get<number>("dinamicas.naipes.bpm", 60));
  const [metronome, setMetronome] = useState(true);
  const [names, setNames] = useState(() => prefs.get<boolean>("dinamicas.naipes.names", true));
  return {
    inst,
    setInst: (id: string) => {
      const next = studyInstrumentById(id);
      if (!next) return;
      setInst(next);
      prefs.set("dinamicas.naipe", id);
    },
    key,
    setKey: (k: ConcertKey) => {
      setKey(k);
      prefs.set("dinamicas.naipes.key", k);
    },
    bpm,
    setBpm: (v: number) => {
      setBpm(v);
      prefs.set("dinamicas.naipes.bpm", v);
    },
    metronome,
    setMetronome,
    names,
    setNames: (v: boolean) => {
      setNames(v);
      prefs.set("dinamicas.naipes.names", v);
    },
  };
}
type SectionalContextState = ReturnType<typeof useSectionalContext>;

/** sorteio repetível: a mesma semente dá a mesma frase (não muda a cada nova renderização) */
const seeded = (seed: number) => () => {
  seed = (seed * 16807 + 11) % 2147483647;
  return seed / 2147483647;
};
/** o que distingue uma frase de outra (alturas e ritmo) */
const fingerprint = (p: Phrase) =>
  p.events.map((e) => `${e.note?.id ?? "-"}/${e.grace?.id ?? ""}/${e.dur}`).join(" ");
const newSeed = () => 1 + Math.floor(Math.random() * 2147483000);

/**
 * /dinamicas/ensaio-de-naipes: músicos do mesmo instrumento tocando juntos. Cada atividade mostra a
 * frase escrita para o naipe e toca um exemplo (sopro sintetizado, na altura real do instrumento)
 * antes de o naipe tocar. ?atividade=<id> escolhe a atividade.
 */
export function SectionalLessonView({ lesson }: { lesson: SectionalLesson }) {
  const [station, go] = useStationParam(STATIONS);
  const ctx = useSectionalContext();
  // as escolhas de cada atividade ficam enquanto a página está aberta
  const [choices, setChoices] = useState<Record<string, Record<string, string>>>({});
  const choice = { ...defaultChoice(station), ...choices[station.id] };
  return (
    <GroupLessonShell
      lesson={lesson}
      stations={STATIONS}
      station={station}
      onStation={go}
      toolbar={
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h2 className="text-lg">Naipe</h2>
          <StudyInstrumentPicker
            value={ctx.inst}
            onChange={ctx.setInst}
            label="Naipe"
            className="w-full sm:w-[260px]"
          />
          <span className="text-[13px] text-muted">
            A partitura sai escrita para este instrumento e o exemplo soa na altura real dele.
          </span>
        </div>
      }
    >
      <SectionalStationView
        station={station}
        ctx={ctx}
        choice={choice}
        onChoice={(c) => setChoices((all) => ({ ...all, [station.id]: c }))}
      />
    </GroupLessonShell>
  );
}

function SectionalStationView({
  station,
  ctx,
  choice,
  onChoice,
}: {
  station: SectionalStation;
  ctx: SectionalContextState;
  choice: Record<string, string>;
  onChoice: (c: Record<string, string>) => void;
}) {
  const seq = useSequence();
  const captions = useCaptions();
  const [seed, setSeed] = useState(newSeed);
  const { inst, key } = ctx;
  const phraseFor = (s: number) => station.build({ inst, key }, choice, seeded(s));
  const choiceKey = JSON.stringify(choice);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const phrase = useMemo(() => phraseFor(seed), [station, inst, key, choiceKey, seed]);

  const play = (p = phrase) => {
    const beat = 60 / ctx.bpm;
    const lead = 4; // a contagem sempre entra: sem ela ninguém sabe onde cai o 1
    const beats = beatsOf(p);
    const notes = perform(p, { bpm: ctx.bpm, transpose: inst.transpose, lead });
    const clicks = countInClicks(ctx.bpm, ctx.metronome ? beats * 2 : 0);
    void seq.playWith(
      () => playWind(notes, clicks, timbreOf(inst.mechanism)),
      notes.map((n) => n.pitch.map((x) => x.midi)),
    );
    captions.run([
      [0, "Contem…"],
      [lead * beat, "Ouçam"],
      ...(ctx.metronome ? [[(lead + beats) * beat, "Vez de vocês!"] as [number, string]] : []),
      [(lead + beats * (ctx.metronome ? 2 : 1)) * beat + 0.3, null],
    ]);
  };
  const stop = () => {
    seq.stop();
    captions.clear();
  };
  /** outra frase da mesma atividade (nunca a mesma da tela) */
  const another = () => {
    const now = fingerprint(phrase);
    let s = newSeed();
    for (let i = 0; i < 30 && fingerprint(phraseFor(s)) === now; i++) s = newSeed();
    setSeed(s);
    play(phraseFor(s));
  };
  // trocar de naipe, tom ou opção para o exemplo que estiver tocando
  useEffect(() => stop, [inst, key, choiceKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useStationKeys({
    play: () => (seq.playing ? stop() : play()),
    advance: another,
  });
  useEffect(() => {
    exposeDebug("sectional", {
      state: () => ({
        station: station.id,
        choice,
        inst: inst.id,
        key,
        written: writtenNotes(phrase).map((n) => n.id),
        writtenMidi: writtenNotes(phrase).map((n) => n.midi),
        measures: phrase.measures,
        playing: seq.playing,
        played: seq.last(),
      }),
    });
    return () => exposeDebug("sectional", null);
  });

  const staffLabel = `${station.title}, escrito para ${inst.name}`;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        {station.options.map((o) => (
          <Segmented
            key={o.id}
            label={o.label}
            value={choice[o.id]!}
            options={o.values.map((v) => ({ value: v.id, label: v.label }))}
            onChange={(v) => onChoice({ ...choice, [o.id]: v })}
          />
        ))}
        {station.usesKey && (
          <Segmented
            label={`Tom (escrito para ${inst.name})`}
            value={key}
            options={CONCERT_KEYS.map((k) => ({ value: k, label: writtenKeyName(inst, k) }))}
            onChange={ctx.setKey}
          />
        )}
        <TempoControls
          bpm={ctx.bpm}
          onBpm={ctx.setBpm}
          metronome={ctx.metronome}
          onMetronome={ctx.setMetronome}
        />
        <Field label="Nomes das notas">
          <Button on={ctx.names} onClick={() => ctx.setNames(!ctx.names)} data-testid="phrase-names-toggle">
            {ctx.names ? "Mostrando" : "Escondidos"}
          </Button>
        </Field>
      </div>
      <ActionBar
        playing={seq.playing}
        onPlay={() => play()}
        onStop={stop}
        playLabel="Ouvir o exemplo"
        onNext={another}
        nextLabel="Outro"
      />
      <Caption text={captions.caption} />
      <div className={`${sheet} px-3 py-4 sm:px-5`} data-testid="phrase-sheet">
        {/* na TV, a frase inteira numa linha; no celular, um compasso por linha */}
        <div className="mx-auto hidden max-w-[1300px] lg:block">
          <PhraseStaff phrase={phrase} perRow={phrase.measures} names={ctx.names} label={staffLabel} />
        </div>
        <div className="mx-auto max-w-[520px] lg:hidden">
          <PhraseStaff phrase={phrase} perRow={1} names={ctx.names} label={staffLabel} />
        </div>
      </div>
      {station.usesKey && (
        <p className="text-[13px] text-muted" data-testid="sectional-key">
          {inst.name}: {writtenKeyName(inst, key)} maior escrito, que soa {keyName(key)} maior.
        </p>
      )}
    </div>
  );
}
