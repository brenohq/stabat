import { useState } from "react";
import { ActionBar, KeyPicker, Segmented, TempoControls, sheet } from "../controls";
import { Caption } from "../Caption";
import { WrittenBoard } from "../WrittenBoard";
import type { EarContext } from "../types";
import { RhythmStaff } from "../../games/RhythmStaff";
import { countInClicks } from "../../../audio/sequence";
import { useCaptions, useEarDebug, useStationKeys } from "../../../hooks/useEarStation";
import { useSequence } from "../../../hooks/useSequence";
import {
  LEVEL_NAMES,
  MEASURE,
  MEASURES,
  SIXTEENTHS_PER_BEAT,
  type RhythmLevel,
} from "../../../lib/games/rhythm/cells";
import { keyOf, type Exercise } from "../../../lib/games/rhythm/measure";
import { rhythmExercise } from "../../../lib/studies/ear/exercises";
import { concertTonic } from "../../../lib/studies/ear/transposition";

const BEATS = (MEASURE * MEASURES) / SIXTEENTHS_PER_BEAT;

/**
 * Ritmo em eco: dois compassos numa nota só (a tônica). A contagem entra antes, o grupo repete nos
 * dois compassos seguintes e revelar mostra a partitura (a mesma do "Bate o ritmo").
 */
export function RhythmStation({ ctx }: { ctx: EarContext }) {
  const seq = useSequence();
  const captions = useCaptions();
  const [level, setLevel] = useState<RhythmLevel>(1);
  const [ex, setEx] = useState<Exercise>(() => rhythmExercise(1, Math.random));
  const [revealed, setRevealed] = useState(false);
  const tonic = concertTonic(ctx.concertKey);

  const play = (e = ex) => {
    const beat = 60 / ctx.bpm;
    const sixteenth = beat / SIXTEENTHS_PER_BEAT;
    const lead = 4; // a contagem sempre entra: sem ela ninguém sabe onde cai o 1
    void seq.play(
      e.events
        .filter((x) => !x.rest)
        .map((x) => ({
          midis: [tonic.midi],
          at: lead * beat + x.on * sixteenth,
          // a nota soa o valor inteiro dela na partitura (só um respiro antes da próxima)
          dur: x.dur * sixteenth - Math.min(0.04, sixteenth * 0.2),
        })),
      countInClicks(ctx.bpm, ctx.metronome ? BEATS * 2 : 0),
    );
    captions.run([
      [0, "Contem…"],
      [lead * beat, "Ouçam"],
      ...(ctx.metronome ? [[(lead + BEATS) * beat, "Vez de vocês!"] as [number, string]] : []),
      [(lead + BEATS * (ctx.metronome ? 2 : 1)) * beat + 0.3, null],
    ]);
  };
  const stop = () => {
    seq.stop();
    captions.clear();
  };
  const next = (lv = level) => {
    const e = rhythmExercise(lv, Math.random, keyOf(ex));
    setEx(e);
    setRevealed(false);
    play(e);
  };
  const advance = () => (revealed ? next() : setRevealed(true));

  useStationKeys({ play: () => (seq.playing ? stop() : play()), advance });
  useEarDebug("ritmo", () => ({
    revealed,
    level,
    events: ex.events.filter((e) => !e.rest).length,
    played: seq.last(),
  }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <KeyPicker value={ctx.concertKey} onChange={ctx.setConcertKey} />
        <Segmented
          label="Ritmos"
          value={level}
          options={([1, 2, 3, 4, 5] as const).map((l) => ({ value: l, label: `${l} · ${LEVEL_NAMES[l]}` }))}
          onChange={(l) => {
            setLevel(l);
            next(l);
          }}
        />
        <TempoControls
          bpm={ctx.bpm}
          onBpm={ctx.setBpm}
          metronome={ctx.metronome}
          onMetronome={ctx.setMetronome}
        />
      </div>
      <ActionBar
        playing={seq.playing}
        onPlay={() => play()}
        onStop={stop}
        playLabel="Tocar o ritmo"
        revealed={revealed}
        onReveal={() => setRevealed(true)}
        onNext={() => next()}
      />
      <Caption text={captions.caption} />
      <div className={`${sheet} px-4 py-4`} data-testid="rhythm-answer">
        {revealed ? (
          <div className="mx-auto max-w-[1180px]">
            {/* na TV, os dois compassos na mesma linha; no celular, um por linha (senão fica miúdo) */}
            <div className="hidden lg:block">
              <RhythmStaff events={ex.events} measures={MEASURES} ruler inline label="Ritmo" />
            </div>
            <div className="mx-auto max-w-[760px] lg:hidden">
              <RhythmStaff events={ex.events} measures={MEASURES} ruler label="Ritmo" />
            </div>
          </div>
        ) : (
          <p className="py-10 text-center font-display text-[40px] text-[#c9bfa9]">?</p>
        )}
      </div>
      <h3 className="text-[18px]">Todos tocam nesta nota</h3>
      <WrittenBoard concert={[tonic]} label="Nota do ritmo" />
    </div>
  );
}
