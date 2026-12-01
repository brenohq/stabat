import { useState } from "react";
import { ActionBar, KeyPicker, Segmented, Stepper, TempoControls } from "../controls";
import { Caption } from "../Caption";
import { WrittenBoard } from "../WrittenBoard";
import type { EarContext } from "../types";
import { countInClicks } from "../../../audio/sequence";
import { useCaptions, useEarDebug, useStationKeys } from "../../../hooks/useEarStation";
import { useSequence } from "../../../hooks/useSequence";
import { ECHO_LEVELS, echoMelody, type EchoLevel } from "../../../lib/studies/ear/exercises";
import { concertTonic, degreeNote, writtenSignature } from "../../../lib/studies/ear/transposition";

/**
 * Eco: a caixa toca uma frase curta (uma nota por tempo) e, com o metrônomo, segue contando os
 * compassos em que o grupo repete. Revelar mostra a frase escrita para cada grupo.
 */
export function EchoStation({ ctx }: { ctx: EarContext }) {
  const seq = useSequence();
  const captions = useCaptions();
  const [level, setLevel] = useState<EchoLevel>(1);
  const [count, setCount] = useState(3);
  const [melody, setMelody] = useState(() => echoMelody(3, 1, Math.random));
  const [revealed, setRevealed] = useState(false);
  const tonic = concertTonic(ctx.concertKey);
  const notes = melody.map((d) => degreeNote(tonic, "major", d));

  const play = (m = melody) => {
    const beat = 60 / ctx.bpm;
    const lead = ctx.metronome ? 4 : 0;
    // a frase ocupa compassos inteiros; o grupo repete no(s) compasso(s) seguinte(s)
    const bars = Math.ceil(m.length / 4) * 4;
    void seq.play(
      m.map((d, i) => ({
        midis: [degreeNote(tonic, "major", d).midi],
        at: (lead + i) * beat,
        dur: beat * 0.92,
      })),
      ctx.metronome ? countInClicks(ctx.bpm, bars * 2) : [],
    );
    const end = (lead + bars * (ctx.metronome ? 2 : 1)) * beat;
    captions.run([
      ...(lead ? [[0, "Contem…"] as [number, string]] : []),
      [lead * beat, "Ouçam"],
      ...(ctx.metronome ? [[(lead + bars) * beat, "Vez de vocês!"] as [number, string]] : []),
      [end + 0.3, null],
    ]);
  };
  const stop = () => {
    seq.stop();
    captions.clear();
  };
  const next = (lv = level, n = count) => {
    // mesmo tamanho e nível: nunca a mesma frase de novo
    const m = echoMelody(n, lv, Math.random, melody);
    setMelody(m);
    setRevealed(false);
    play(m);
  };
  const advance = () => (revealed ? next() : setRevealed(true));

  useStationKeys({ play: () => (seq.playing ? stop() : play()), advance });
  useEarDebug("eco", () => ({ revealed, concert: notes.map((n) => n.id), played: seq.last() }));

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
          label="Notas da frase"
          value={level}
          options={([1, 2, 3] as const).map((l) => ({ value: l, label: ECHO_LEVELS[l].name }))}
          onChange={(l) => {
            setLevel(l);
            next(l);
          }}
        />
        <Stepper
          label="Tamanho"
          value={count}
          min={2}
          max={8}
          format={(v) => `${v} notas`}
          onChange={(n) => {
            setCount(n);
            next(level, n);
          }}
        />
        <TempoControls
          bpm={ctx.bpm}
          onBpm={ctx.setBpm}
          metronome={ctx.metronome}
          onMetronome={ctx.setMetronome}
        />
      </div>
      <p className="text-[14px] text-muted">{ECHO_LEVELS[level].detail}</p>
      <ActionBar
        playing={seq.playing}
        onPlay={() => play()}
        onStop={stop}
        playLabel="Tocar a frase"
        revealed={revealed}
        onReveal={() => setRevealed(true)}
        onNext={() => next()}
      />
      <Caption text={captions.caption} />
      <WrittenBoard
        concert={notes}
        signature={(g) => writtenSignature(ctx.concertKey, g)}
        hidden={!revealed}
        label="Frase"
      />
    </div>
  );
}
