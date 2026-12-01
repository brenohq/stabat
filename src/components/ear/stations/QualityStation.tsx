import { useState } from "react";
import { ActionBar, Answer, Segmented } from "../controls";
import { WrittenBoard } from "../WrittenBoard";
import { useEarDebug, useStationKeys } from "../../../hooks/useEarStation";
import { useSequence } from "../../../hooks/useSequence";
import { randomQuality, randomRoot, triad, type Quality } from "../../../lib/studies/ear/exercises";
import type { WrittenNote } from "../../../lib/studies/notes";

type Style = "arpeggio" | "block";
const LABELS: Record<Quality, { name: string; feel: string }> = {
  major: { name: "Maior", feel: "aberto, alegre" },
  minor: { name: "Menor", feel: "fechado, triste" },
};

/** Maior ou menor? Um acorde de cada vez, de uma fundamental sorteada. */
export function QualityStation() {
  const seq = useSequence();
  const [style, setStyle] = useState<Style>("arpeggio");
  const [q, setQ] = useState(() => ({ root: randomRoot(Math.random), quality: randomQuality(Math.random) }));
  const [revealed, setRevealed] = useState(false);
  const chord = triad(q.root, q.quality);

  const play = (notes: WrittenNote[] = chord) => {
    const midis = notes.map((n) => n.midi);
    void seq.play(
      style === "arpeggio"
        ? [...midis.map((m, i) => ({ midis: [m], at: i * 0.45, dur: 0.45 })), { midis, at: 1.5, dur: 2 }]
        : [{ midis, at: 0, dur: 2.2 }],
    );
  };
  const next = () => {
    let root = randomRoot(Math.random);
    while (root.id === q.root.id) root = randomRoot(Math.random);
    const quality = randomQuality(Math.random);
    setQ({ root, quality });
    setRevealed(false);
    play(triad(root, quality));
  };
  const advance = () => (revealed ? next() : setRevealed(true));

  useStationKeys({ play: () => (seq.playing ? seq.stop() : play()), advance });
  useEarDebug("maior-menor", () => ({
    revealed,
    answer: q.quality,
    chord: chord.map((n) => n.id),
    played: seq.last(),
  }));

  return (
    <div className="flex flex-col gap-4">
      <Segmented
        label="Como tocar"
        value={style}
        options={[
          { value: "arpeggio", label: "Nota por nota e junto" },
          { value: "block", label: "Só junto" },
        ]}
        onChange={setStyle}
      />
      <ActionBar
        playing={seq.playing}
        onPlay={() => play()}
        onStop={seq.stop}
        playLabel="Tocar o acorde"
        revealed={revealed}
        onReveal={() => setRevealed(true)}
        onNext={next}
      />
      <Answer revealed={revealed}>
        <div className="flex flex-col items-center">
          <span
            className="font-display text-[clamp(48px,7vw,88px)] leading-none text-[#1f2a44]"
            data-testid="ear-answer-label"
          >
            {LABELS[q.quality].name}
          </span>
          <span className="mt-2 text-[20px] text-[#5b6070]">{LABELS[q.quality].feel}</span>
        </div>
      </Answer>
      {revealed && <WrittenBoard concert={chord} label="Acorde" />}
    </div>
  );
}
