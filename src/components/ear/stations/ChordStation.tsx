import { useState } from "react";
import { Button } from "../../ui";
import { ActionBar, Field, KeyPicker, Segmented, sheet } from "../controls";
import type { EarContext } from "../types";
import { colorOf } from "../../studies/chromaticLayout";
import { useDrones } from "../../../hooks/useDrones";
import { useEarDebug, useStationKeys } from "../../../hooks/useEarStation";
import { useSequence } from "../../../hooks/useSequence";
import { STUDY_INSTRUMENTS } from "../../../lib/fingering/instruments";
import { triad, type Quality } from "../../../lib/studies/ear/exercises";
import { concertTonic, writtenForInstrument, type ConcertKey } from "../../../lib/studies/ear/transposition";
import { frequency } from "../../../lib/studies/notes";

/** 0 = fundamental, 1 = terça, 2 = quinta (índice na tríade) */
type Role = 0 | 1 | 2;
const ROLE_NAMES = ["Fundamental", "Terça", "Quinta"] as const;
const ROLE_IDS = ["root", "third", "fifth"] as const;
/** graves na fundamental, saxes altos e saxhorn na quinta, os agudos na terça */
const DEFAULT_ROLES: Record<string, Role> = {
  "flauta-doce": 1,
  clarinete: 1,
  trompete: 1,
  "sax-alto": 2,
  saxhorn: 2,
  "sax-tenor": 0,
  trombone: 0,
  bombardino: 0,
  tuba: 0,
  sousafone: 0,
};

/** Montar o acorde: cada instrumento numa nota da tríade, os bordões de cada nota e maior ↔ menor. */
export function ChordStation({ ctx }: { ctx: EarContext }) {
  const seq = useSequence();
  const drones = useDrones();
  const [quality, setQuality] = useState<Quality>("major");
  const [roles, setRoles] = useState(DEFAULT_ROLES);
  const chordOf = (k: ConcertKey, q: Quality) => triad(concertTonic(k), q);
  const chord = chordOf(ctx.concertKey, quality);
  // a fundamental uma oitava abaixo, como os graves tocam
  const freqOf = (notes: typeof chord, r: Role) => frequency(notes[r]!.midi - (r === 0 ? 12 : 0));

  /** troca tom ou qualidade e muda junto os bordões ligados */
  const retune = (k: ConcertKey, q: Quality) => {
    const notes = chordOf(k, q);
    ROLE_IDS.forEach((id, r) => drones.isOn(id) && drones.set(id, freqOf(notes, r as Role)));
  };
  const toggleDrone = (r: Role) => {
    const id = ROLE_IDS[r];
    drones.set(id, drones.isOn(id) ? null : freqOf(chord, r));
  };
  const playChord = () => {
    drones.stopAll();
    const midis = chord.map((n, r) => n.midi - (r === 0 ? 12 : 0));
    void seq.play([
      ...midis.map((m, i) => ({ midis: [m], at: i * 0.5, dur: 0.5 })),
      { midis, at: 1.6, dur: 2.2 },
    ]);
  };
  const flip = () => {
    const q = quality === "major" ? "minor" : "major";
    setQuality(q);
    retune(ctx.concertKey, q);
  };

  useStationKeys({ play: () => (seq.playing ? seq.stop() : playChord()), advance: flip });
  useEarDebug("acorde", () => ({
    quality,
    chord: chord.map((n) => n.id),
    drones: Object.keys(drones.on),
    played: seq.last(),
  }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <KeyPicker
          value={ctx.concertKey}
          onChange={(k) => {
            ctx.setConcertKey(k);
            retune(k, quality);
          }}
        />
        <Segmented
          label="Acorde"
          value={quality}
          options={[
            { value: "major", label: "Maior" },
            { value: "minor", label: "Menor" },
          ]}
          onChange={(q) => {
            setQuality(q);
            retune(ctx.concertKey, q);
          }}
        />
        <Field label="Bordão de cada nota">
          <div className="flex flex-wrap gap-1.5">
            {ROLE_IDS.map((id, r) => (
              <Button
                key={id}
                on={drones.isOn(id)}
                onClick={() => toggleDrone(r as Role)}
                data-testid={`drone-${id}`}
              >
                {ROLE_NAMES[r]}
              </Button>
            ))}
          </div>
        </Field>
      </div>
      <ActionBar
        playing={seq.playing}
        onPlay={playChord}
        onStop={seq.stop}
        playLabel="Tocar o acorde"
        onNext={flip}
        nextLabel={quality === "major" ? "Trocar para menor" : "Trocar para maior"}
      />
      <p className="text-[15px] text-muted">
        Toque no papel de um instrumento para trocar a nota dele. A terça é a nota que muda entre maior e
        menor.
      </p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5" data-testid="chord-grid">
        {STUDY_INSTRUMENTS.map((inst) => {
          const role = roles[inst.id] ?? 0;
          const [note] = writtenForInstrument([chord[role]!], inst);
          return (
            <div
              key={inst.id}
              className={`${sheet} flex flex-col items-center gap-1 px-3 py-3 text-center`}
              data-testid="chord-instrument"
              data-instrument={inst.id}
            >
              <span className="text-[15px] font-semibold text-[#1f2a44]">{inst.name}</span>
              <span
                className="font-display text-[clamp(30px,3.2vw,44px)] leading-tight font-semibold"
                style={{ color: colorOf(note!.letter) }}
                data-testid="chord-note"
              >
                {note!.name}
              </span>
              <button
                type="button"
                onClick={() => setRoles({ ...roles, [inst.id]: ((role + 1) % 3) as Role })}
                className={`rounded-full border px-3 py-0.5 text-[13px] font-semibold ${
                  role === 1
                    ? "border-[#1f2a44] bg-[#1f2a44] text-[#f3eee4]"
                    : "border-[#c9bfa9] text-[#5b6070] hover:border-[#1f2a44]"
                }`}
                aria-label={`${inst.name}: ${ROLE_NAMES[role]}. Trocar`}
                data-testid="chord-role"
              >
                {ROLE_NAMES[role]}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
