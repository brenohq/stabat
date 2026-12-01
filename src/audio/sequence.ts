/**
 * Sequências agendadas no relógio do áudio (melodias, acordes, ritmos da Percepção em grupo): cada
 * nota de piano e cada clique do metrônomo entra na hora exata, sem depender de timers da página.
 */
import { loadPiano, pianoNote, type Voice } from "./piano";
import { audio, click } from "./sfx";

export interface SeqNote {
  /** MIDI de cada nota que soa junto (acorde = várias) */
  midis: number[];
  /** segundos desde o começo da sequência */
  at: number;
  dur: number;
}

export interface SeqClick {
  at: number;
  accent: boolean;
}

export interface Sequence {
  /** para tudo agora (abafa as notas e cancela o que ainda não tocou) */
  stop(): void;
  /** segundos até o fim, a partir de agora */
  length: number;
}

/** toca a sequência (as amostras do piano são baixadas na primeira vez) */
export async function playSequence(notes: SeqNote[], clicks: SeqClick[] = []): Promise<Sequence | null> {
  const a = audio();
  if (!a) return null;
  const buffers = await loadPiano();
  const t0 = a.currentTime + 0.08;
  const voices: Voice[] = [];
  for (const n of notes) {
    const gain = 0.8 / Math.sqrt(n.midis.length);
    for (const m of n.midis) {
      const v = pianoNote(m, buffers, gain, t0 + n.at);
      if (!v) continue;
      v.release(t0 + n.at + n.dur);
      voices.push(v);
    }
  }
  const oscs = clicks.map((c) => click(c.accent, t0 + c.at)).filter((o) => o !== null);
  const end = Math.max(0, ...notes.map((n) => n.at + n.dur), ...clicks.map((c) => c.at + 0.1));
  return {
    length: end + 0.08,
    stop() {
      const now = a.currentTime;
      voices.forEach((v) => v.release(now));
      oscs.forEach((o) => {
        try {
          o.stop(now);
        } catch {
          // já parou
        }
      });
    },
  };
}

/** os cliques: a contagem (`countIn` tempos) e mais `beats` tempos depois dela */
export function countInClicks(bpm: number, beats = 0, countIn = 4): SeqClick[] {
  const beat = 60 / bpm;
  return Array.from({ length: countIn + beats }, (_, i) => ({ at: i * beat, accent: i % 4 === 0 }));
}
