/**
 * O exemplo do Ensaio de naipes: um sopro sintetizado no Web Audio (nada para baixar), na altura de
 * concerto do instrumento. Diferente do piano, ele segura o som, liga notas sem novo ataque (legato),
 * escorrega entre alturas (glissando) e cresce ou diminui no meio da nota (dinâmicas): o timbre abre
 * com o volume, como num instrumento de sopro de verdade. Também faz tremolo e vibrato.
 */
import type { Mechanism } from "../lib/fingering/tables";
import type { WindNote } from "../lib/studies/sectional/phrase";
import { frequency } from "../lib/studies/notes";
import type { SeqClick, Sequence } from "./sequence";
import { audio, click } from "./sfx";

export type Timbre = "brass" | "sax" | "clarinet" | "flute";

export const timbreOf = (m: Mechanism): Timbre =>
  m === "sax" ? "sax" : m === "clarinet" ? "clarinet" : m === "recorder" ? "flute" : "brass";

const WAVE: Record<Timbre, OscillatorType> = {
  brass: "sawtooth",
  sax: "sawtooth",
  clarinet: "square",
  flute: "triangle",
};
/** quanto o filtro abre (em múltiplos da fundamental) no volume máximo */
const BRIGHT: Record<Timbre, number> = { brass: 9, sax: 6, clarinet: 5, flute: 4 };
const RELEASE = 0.06;

/** toca as notas (segundos desde agora) e os cliques do metrônomo */
export function playWind(notes: WindNote[], clicks: SeqClick[], timbre: Timbre): Sequence | null {
  const a = audio();
  if (!a) return null;
  const t0 = a.currentTime + 0.08;
  const master = a.createGain();
  master.gain.value = 0.55;
  const comp = a.createDynamicsCompressor();
  master.connect(comp).connect(a.destination);
  const oscs: OscillatorNode[] = [];

  for (const n of notes) {
    const start = t0 + Math.max(0, n.start);
    const end = t0 + n.end;
    const f0 = frequency(n.pitch[0]!.midi);
    const osc = a.createOscillator();
    osc.type = WAVE[timbre];
    // vibrato: o pedido na frase; sem pedido, um pouco só na flauta e no sax (os metais da banda tocam retos)
    const vib =
      n.vibrato !== undefined
        ? n.vibrato
        : timbre === "flute" || timbre === "sax"
          ? { start: n.start + 0.25, rate: 5, cents: 7 }
          : null;
    if (vib) {
      const lfo = a.createOscillator();
      const depth = a.createGain();
      const from = t0 + Math.max(0, vib.start);
      lfo.frequency.value = vib.rate;
      // a onda entra aos poucos, como no instrumento
      depth.gain.setValueAtTime(0, start);
      depth.gain.setValueAtTime(0, from);
      depth.gain.linearRampToValueAtTime(vib.cents, from + 0.3);
      lfo.connect(depth).connect(osc.detune);
      lfo.start(start);
      lfo.stop(end + RELEASE + 0.05);
      oscs.push(lfo);
    }
    for (const p of n.pitch) {
      const at = Math.max(start, t0 + p.at);
      if (p.slide) osc.frequency.exponentialRampToValueAtTime(frequency(p.midi), at);
      else osc.frequency.setValueAtTime(frequency(p.midi), at);
    }
    const filter = a.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = timbre === "brass" ? 1.6 : 0.7;
    const amp = a.createGain();
    osc.connect(filter).connect(amp).connect(master);

    const cutoff = (v: number) => Math.min(16000, Math.max(250, f0 * (1.3 + BRIGHT[timbre] * v)));
    const first = n.gain[0]!.value;
    const peak = first * (1 + n.accent);
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(peak, start + n.attack);
    filter.frequency.setValueAtTime(cutoff(peak * 0.4), start);
    filter.frequency.linearRampToValueAtTime(cutoff(peak), start + n.attack);
    let settled = start + n.attack;
    if (n.accent) {
      settled += 0.14;
      amp.gain.linearRampToValueAtTime(first, settled);
      filter.frequency.linearRampToValueAtTime(cutoff(first), settled);
    }
    let last = first;
    for (const g of n.gain) {
      const at = t0 + g.at;
      if (at <= settled) continue;
      amp.gain.linearRampToValueAtTime(g.value, at);
      filter.frequency.linearRampToValueAtTime(cutoff(g.value), at);
      last = g.value;
    }
    amp.gain.setValueAtTime(last, Math.max(settled, end));
    amp.gain.linearRampToValueAtTime(0, Math.max(settled, end) + RELEASE);
    osc.start(start);
    osc.stop(Math.max(settled, end) + RELEASE + 0.05);
    oscs.push(osc);
  }
  const ticks = clicks.map((c) => click(c.accent, t0 + c.at)).filter((o) => o !== null);
  const length = Math.max(0, ...notes.map((n) => n.end + RELEASE), ...clicks.map((c) => c.at + 0.1)) + 0.08;
  return {
    length,
    stop() {
      const now = a.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(0, now + 0.04);
      for (const o of [...oscs, ...ticks]) {
        try {
          o.stop(now + 0.05);
        } catch {
          // já parou
        }
      }
    },
  };
}
