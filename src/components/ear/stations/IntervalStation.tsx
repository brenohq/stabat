import { useState } from "react";
import { Button } from "../../ui";
import { ActionBar, Answer, Field, Segmented } from "../controls";
import { WrittenBoard } from "../WrittenBoard";
import { useEarDebug, useStationKeys } from "../../../hooks/useEarStation";
import { useSequence } from "../../../hooks/useSequence";
import {
  DEFAULT_INTERVALS,
  INTERVALS,
  intervalQuestion,
  type IntervalDirection,
  type IntervalQuestion,
} from "../../../lib/studies/ear/exercises";

/** Intervalos: duas notas, o nome do salto e a música que começa com ele. */
export function IntervalStation() {
  const seq = useSequence();
  const [ids, setIds] = useState(DEFAULT_INTERVALS);
  const [direction, setDirection] = useState<IntervalDirection>("up");
  const [q, setQ] = useState<IntervalQuestion>(() => intervalQuestion(DEFAULT_INTERVALS, "up", Math.random));
  const [revealed, setRevealed] = useState(false);

  const play = (question = q, dir = direction) => {
    const [a, b] = question.notes.map((n) => n.midi) as [number, number];
    void seq.play(
      dir === "together"
        ? [{ midis: [a, b], at: 0, dur: 2.2 }]
        : [
            { midis: [a], at: 0, dur: 1 },
            { midis: [b], at: 1.05, dur: 1.4 },
          ],
    );
  };
  const next = (pool = ids, dir = direction) => {
    const question = intervalQuestion(pool, dir, Math.random);
    setQ(question);
    setRevealed(false);
    play(question, dir);
  };
  const advance = () => (revealed ? next() : setRevealed(true));

  useStationKeys({ play: () => (seq.playing ? seq.stop() : play()), advance });
  useEarDebug("intervalos", () => ({
    revealed,
    answer: q.interval.id,
    notes: q.notes.map((n) => n.id),
    played: seq.last(),
  }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <Field label="Intervalos que entram">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Intervalos que entram">
            {INTERVALS.map((iv) => {
              const on = ids.includes(iv.id);
              return (
                <Button
                  key={iv.id}
                  on={on}
                  aria-label={iv.name}
                  disabled={on && ids.length === 1}
                  onClick={() => {
                    const pool = on ? ids.filter((x) => x !== iv.id) : [...ids, iv.id];
                    setIds(pool);
                    if (!pool.includes(q.interval.id)) {
                      setQ(intervalQuestion(pool, direction, Math.random));
                      setRevealed(false);
                    }
                  }}
                  className="!text-[15px]"
                >
                  {iv.short}
                </Button>
              );
            })}
          </div>
        </Field>
        <Segmented
          label="Como tocar"
          value={direction}
          options={[
            { value: "up", label: "Subindo" },
            { value: "down", label: "Descendo" },
            { value: "together", label: "Juntas" },
          ]}
          onChange={(d) => {
            setDirection(d);
            next(ids, d);
          }}
        />
      </div>
      <ActionBar
        playing={seq.playing}
        onPlay={() => play()}
        onStop={seq.stop}
        playLabel="Tocar o intervalo"
        revealed={revealed}
        onReveal={() => setRevealed(true)}
        onNext={() => next()}
      />
      <Answer revealed={revealed}>
        <div className="flex flex-col items-center gap-2">
          <span
            className="font-display text-[clamp(44px,6vw,76px)] leading-none text-[#1f2a44]"
            data-testid="ear-answer-label"
          >
            {q.interval.name}
          </span>
          <span className="text-[clamp(17px,1.8vw,22px)] text-[#5b6070]">♪ {q.interval.song}</span>
        </div>
      </Answer>
      {revealed && <WrittenBoard concert={q.notes} label="Intervalo" />}
    </div>
  );
}
