import { useState } from "react";
import { Button } from "../../ui";
import { ActionBar, Field, KeyPicker, Segmented } from "../controls";
import { WrittenBoard } from "../WrittenBoard";
import type { EarContext } from "../types";
import { useEarDebug, useStationKeys } from "../../../hooks/useEarStation";
import { useSequence } from "../../../hooks/useSequence";
import { findNoteDegree } from "../../../lib/studies/ear/exercises";
import { concertTonic, degreeNote, writtenSignature } from "../../../lib/studies/ear/transposition";

/** Um som da escala: cada um procura no instrumento; revelar mostra o nome em cada grupo. */
export function FindNoteStation({ ctx }: { ctx: EarContext }) {
  const seq = useSequence();
  const [high, setHigh] = useState(4);
  const [withTonic, setWithTonic] = useState(true);
  const [degree, setDegree] = useState(() => findNoteDegree(4, Math.random));
  const [revealed, setRevealed] = useState(false);
  const tonic = concertTonic(ctx.concertKey);
  const note = degreeNote(tonic, "major", degree);

  const play = (d = degree) => {
    const n = degreeNote(tonic, "major", d);
    void seq.play(
      withTonic
        ? [
            { midis: [tonic.midi], at: 0, dur: 0.9 },
            { midis: [n.midi], at: 1.4, dur: 1.8 },
          ]
        : [{ midis: [n.midi], at: 0, dur: 1.8 }],
    );
  };
  const next = (h = high) => {
    const d = findNoteDegree(h, Math.random, degree);
    setDegree(d);
    setRevealed(false);
    play(d);
  };
  const advance = () => (revealed ? next() : setRevealed(true));

  useStationKeys({ play: () => (seq.playing ? seq.stop() : play()), advance });
  useEarDebug("achar-a-nota", () => ({ revealed, concert: note.id, played: seq.last() }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <KeyPicker
          value={ctx.concertKey}
          onChange={(k) => {
            ctx.setConcertKey(k);
            setRevealed(false);
          }}
        />
        <Segmented
          label="Notas"
          value={high}
          options={[
            { value: 4, label: "Da tônica à 5ª" },
            { value: 7, label: "A oitava toda" },
          ]}
          onChange={(h) => {
            setHigh(h);
            next(h);
          }}
        />
        <Field label="Antes da nota">
          <Button on={withTonic} onClick={() => setWithTonic(!withTonic)}>
            {withTonic ? "Toca a tônica" : "Sem a tônica"}
          </Button>
        </Field>
      </div>
      <ActionBar
        playing={seq.playing}
        onPlay={() => play()}
        onStop={seq.stop}
        playLabel="Tocar a nota"
        revealed={revealed}
        onReveal={() => setRevealed(true)}
        onNext={() => next()}
      >
        <Button
          className="min-h-[52px] rounded-[12px] px-4 !text-[16px]"
          onClick={() => void seq.play([{ midis: [tonic.midi], at: 0, dur: 1.5 }])}
        >
          Só a tônica
        </Button>
      </ActionBar>
      <WrittenBoard
        concert={[note]}
        signature={(g) => writtenSignature(ctx.concertKey, g)}
        hidden={!revealed}
        label="Nota"
      />
    </div>
  );
}
