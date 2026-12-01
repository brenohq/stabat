import type { ConcertKey } from "../../lib/studies/ear/transposition";

/** o que vale para todas as atividades do encontro (lembrado no aparelho) */
export interface EarContext {
  concertKey: ConcertKey;
  setConcertKey: (k: ConcertKey) => void;
  bpm: number;
  setBpm: (v: number) => void;
  metronome: boolean;
  setMetronome: (v: boolean) => void;
}
