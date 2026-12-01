import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { playSequence, type SeqClick, type SeqNote, type Sequence } from "../audio/sequence";
import { audio, stopSfx } from "../audio/sfx";

/**
 * Uma sequência por vez (tocar outra para a anterior). `playing` fica ligado até a última nota
 * acabar; `last()` devolve as notas da última sequência (para os testes).
 */
export function useSequence() {
  const [playing, setPlaying] = useState(false);
  const current = useRef<Sequence | null>(null);
  const timer = useRef<number | null>(null);
  const run = useRef(0);
  const last = useRef<number[][]>([]);

  const stop = useCallback(() => {
    run.current++;
    current.current?.stop();
    current.current = null;
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setPlaying(false);
  }, []);

  const play = useCallback(
    async (notes: SeqNote[], clicks: SeqClick[] = []) => {
      stop();
      audio(); // liga o som ainda dentro do toque (o iPhone exige), antes de esperar as amostras
      const mine = run.current;
      setPlaying(true);
      last.current = notes.map((n) => n.midis);
      const seq = await playSequence(notes, clicks).catch(() => null);
      if (run.current !== mine) return seq?.stop();
      if (!seq) return setPlaying(false);
      current.current = seq;
      timer.current = window.setTimeout(() => {
        if (run.current !== mine) return;
        current.current = null;
        setPlaying(false);
      }, seq.length * 1000);
    },
    [stop],
  );

  useEffect(
    () => () => {
      stop();
      stopSfx();
    },
    [stop],
  );

  return useMemo(() => ({ playing, play, stop, last: () => last.current }), [playing, play, stop]);
}

export type SequencePlayer = ReturnType<typeof useSequence>;
