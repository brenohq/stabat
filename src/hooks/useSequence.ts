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

  /** toca o que `start` agendar (piano, sopro…); `played` = as alturas, para os testes */
  const playWith = useCallback(
    async (start: () => Promise<Sequence | null> | Sequence | null, played: number[][]) => {
      stop();
      audio(); // liga o som ainda dentro do toque (o iPhone exige), antes de esperar as amostras
      const mine = run.current;
      setPlaying(true);
      last.current = played;
      const seq = await Promise.resolve()
        .then(start)
        .catch(() => null);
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

  const play = useCallback(
    (notes: SeqNote[], clicks: SeqClick[] = []) =>
      playWith(
        () => playSequence(notes, clicks),
        notes.map((n) => n.midis),
      ),
    [playWith],
  );

  useEffect(
    () => () => {
      stop();
      stopSfx();
    },
    [stop],
  );

  return useMemo(
    () => ({ playing, play, playWith, stop, last: () => last.current }),
    [playing, play, playWith, stop],
  );
}

export type SequencePlayer = ReturnType<typeof useSequence>;
