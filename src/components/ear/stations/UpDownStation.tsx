import { useState } from "react";
import { ActionBar, Answer, Segmented } from "../controls";
import { useEarDebug, useStationKeys } from "../../../hooks/useEarStation";
import { useSequence } from "../../../hooks/useSequence";
import {
  UP_DOWN_LEVELS,
  upDownPair,
  type Direction,
  type UpDownLevel,
  type UpDownPair,
} from "../../../lib/studies/ear/exercises";

const ANSWERS: Record<Direction, { arrow: string; label: string }> = {
  up: { arrow: "↑", label: "Sobe" },
  down: { arrow: "↓", label: "Desce" },
  same: { arrow: "=", label: "Igual" },
};

/** Duas notas: sobe, desce ou repete? Responde com a mão, sem instrumento. */
export function UpDownStation() {
  const seq = useSequence();
  const [level, setLevel] = useState<UpDownLevel>(1);
  const [pair, setPair] = useState<UpDownPair>(() => upDownPair(1, Math.random));
  const [revealed, setRevealed] = useState(false);

  const play = (p = pair) =>
    void seq.play([
      { midis: [p.first], at: 0, dur: 0.9 },
      { midis: [p.second], at: 1.1, dur: 1.3 },
    ]);
  const next = (lv = level) => {
    const p = upDownPair(lv, Math.random);
    setPair(p);
    setRevealed(false);
    play(p);
  };
  const advance = () => (revealed ? next() : setRevealed(true));

  useStationKeys({ play: () => (seq.playing ? seq.stop() : play()), advance });
  useEarDebug("sobe-desce", () => ({ revealed, answer: pair.answer, pair, played: seq.last() }));

  const a = ANSWERS[pair.answer];
  return (
    <div className="flex flex-col gap-4">
      <Segmented
        label="Distância entre as notas"
        value={level}
        options={([1, 2, 3] as const).map((l) => ({
          value: l,
          label: `${UP_DOWN_LEVELS[l].name} (${UP_DOWN_LEVELS[l].detail})`,
        }))}
        onChange={(l) => {
          setLevel(l);
          next(l);
        }}
      />
      <ActionBar
        playing={seq.playing}
        onPlay={() => play()}
        onStop={seq.stop}
        playLabel="Tocar as duas notas"
        revealed={revealed}
        onReveal={() => setRevealed(true)}
        onNext={() => next()}
      />
      <Answer revealed={revealed}>
        <div className="flex items-center gap-6">
          <span className="font-display text-[clamp(80px,12vw,140px)] leading-none text-[#1f2a44]">
            {a.arrow}
          </span>
          <span
            className="font-display text-[clamp(40px,6vw,72px)] text-[#1f2a44]"
            data-testid="ear-answer-label"
          >
            {a.label}
          </span>
        </div>
      </Answer>
    </div>
  );
}
