import { Button, SwapLabel } from "../../ui";
import { ActionBar, KeyPicker, TempoControls } from "../controls";
import { WrittenBoard } from "../WrittenBoard";
import type { EarContext } from "../types";
import { useDrones } from "../../../hooks/useDrones";
import { useEarDebug, useStationKeys } from "../../../hooks/useEarStation";
import { useSequence } from "../../../hooks/useSequence";
import { PENTATONIC_DEGREES } from "../../../lib/studies/ear/exercises";
import {
  concertTonic,
  degreeNote,
  writtenSignature,
  type ConcertKey,
} from "../../../lib/studies/ear/transposition";
import { frequency } from "../../../lib/studies/notes";
import { upAndDown } from "../../../lib/studies/scales";

/** Improviso: bordão (tônica e quinta) e a pentatônica maior escrita para cada grupo. */
export function ImproStation({ ctx }: { ctx: EarContext }) {
  const seq = useSequence();
  const drones = useDrones();
  const notesOf = (k: ConcertKey) => PENTATONIC_DEGREES.map((d) => degreeNote(concertTonic(k), "major", d));
  const notes = notesOf(ctx.concertKey);
  const on = drones.isOn("tonic");

  const sound = (k: ConcertKey, enable: boolean) => {
    const tonic = concertTonic(k);
    drones.set("tonic", enable ? frequency(tonic.midi - 12) : null);
    drones.set("fifth", enable ? frequency(degreeNote(tonic, "major", 4).midi - 12) : null);
  };
  const playScale = () => {
    const beat = 60 / ctx.bpm;
    void seq.play(upAndDown(notes).map((n, i) => ({ midis: [n.midi], at: i * beat, dur: beat * 0.92 })));
  };

  useStationKeys({ play: () => sound(ctx.concertKey, !on) });
  useEarDebug("improviso", () => ({ drone: on, notes: notes.map((n) => n.id), played: seq.last() }));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <KeyPicker
          value={ctx.concertKey}
          onChange={(k) => {
            ctx.setConcertKey(k);
            if (on) sound(k, true);
          }}
        />
        <TempoControls bpm={ctx.bpm} onBpm={ctx.setBpm} />
      </div>
      <ActionBar
        playing={on}
        onPlay={() => sound(ctx.concertKey, true)}
        onStop={() => sound(ctx.concertKey, false)}
        playLabel="Ligar o bordão"
      >
        <Button
          className="min-h-[52px] rounded-[12px] px-4 !text-[16px]"
          on={seq.playing}
          onClick={() => (seq.playing ? seq.stop() : playScale())}
          data-testid="ear-scale"
        >
          <SwapLabel on={seq.playing} onLabel="Parar" offLabel="Ouvir a pentatônica" />
        </Button>
      </ActionBar>
      <ul className="grid gap-1.5 text-[16px] sm:grid-cols-3">
        <li>1. Comece com duas ou três notas.</li>
        <li>2. Faça uma frase curta e pare: o vizinho responde.</li>
        <li>3. Termine na primeira nota: soa como “ponto final”.</li>
      </ul>
      <WrittenBoard
        concert={notes}
        signature={(g) => writtenSignature(ctx.concertKey, g)}
        label="Pentatônica"
      />
    </div>
  );
}
