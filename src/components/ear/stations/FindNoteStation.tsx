import { useEffect, useRef, useState } from "react";
import { Button } from "../../ui";
import { ActionBar, Field, KeyPicker, Segmented } from "../controls";
import { WrittenBoard } from "../WrittenBoard";
import type { EarContext } from "../types";
import { useDrones } from "../../../hooks/useDrones";
import { useEarDebug, useStationKeys } from "../../../hooks/useEarStation";
import { useSequence } from "../../../hooks/useSequence";
import { findNoteDegree } from "../../../lib/studies/ear/exercises";
import { concertTonic, degreeNote, writtenSignature } from "../../../lib/studies/ear/transposition";
import { frequency } from "../../../lib/studies/notes";

/** quando a nota entra depois da tônica (segundos) */
const AFTER_TONIC = 1.4;

/**
 * Um som da escala: cada um procura no instrumento; revelar mostra o nome em cada grupo. A nota
 * fica soando (piano no ataque e um som contínuo por baixo) até parar ou passar para a próxima, para
 * dar tempo de ir experimentando notas até achar.
 */
export function FindNoteStation({ ctx }: { ctx: EarContext }) {
  const seq = useSequence();
  const drones = useDrones();
  const holdTimer = useRef<number | null>(null);
  const [waiting, setWaiting] = useState(false);
  const holding = drones.isOn("note");
  const [high, setHigh] = useState(4);
  const [withTonic, setWithTonic] = useState(true);
  const [degree, setDegree] = useState(() => findNoteDegree(4, Math.random));
  const [revealed, setRevealed] = useState(false);
  const tonic = concertTonic(ctx.concertKey);
  const note = degreeNote(tonic, "major", degree);

  const cancelHold = () => {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
    holdTimer.current = null;
    setWaiting(false);
  };
  const stop = () => {
    cancelHold();
    seq.stop();
    drones.stopAll();
  };
  const play = (d = degree) => {
    stop();
    const n = degreeNote(tonic, "major", d);
    const at = withTonic ? AFTER_TONIC : 0;
    void seq.play([
      ...(withTonic ? [{ midis: [tonic.midi], at: 0, dur: 0.9 }] : []),
      { midis: [n.midi], at, dur: 4 },
    ]);
    // o som contínuo entra na hora da nota (na 1ª vez o piano ainda baixa as amostras e chega depois)
    setWaiting(true);
    holdTimer.current = window.setTimeout(
      () => {
        holdTimer.current = null;
        setWaiting(false);
        drones.set("note", frequency(n.midi));
      },
      (at + 0.1) * 1000,
    );
  };
  useEffect(
    () => () => {
      if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
    },
    [],
  );
  const sounding = seq.playing || holding || waiting;
  const next = (h = high) => {
    const d = findNoteDegree(h, Math.random, degree);
    setDegree(d);
    setRevealed(false);
    play(d);
  };
  const advance = () => (revealed ? next() : setRevealed(true));

  useStationKeys({ play: () => (sounding ? stop() : play()), advance });
  useEarDebug("achar-a-nota", () => ({ revealed, concert: note.id, played: seq.last(), holding }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <KeyPicker
          value={ctx.concertKey}
          onChange={(k) => {
            stop();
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
        playing={sounding}
        onPlay={() => play()}
        onStop={stop}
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
