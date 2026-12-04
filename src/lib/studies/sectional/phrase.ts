/**
 * Ensaio de naipes: a frase curta que o naipe lê e toca junto. Notas escritas (clave de sol, como na
 * parte do instrumento), ritmo em semicolcheias (semínima = 4), articulações, dinâmicas, ligaduras,
 * glissandos, apogiaturas, trinados, tremolos e vibrato. `perform` transforma a frase no exemplo que a caixa toca. Puro.
 */
import type { Accidental, WrittenNote } from "../notes";
import type { KeySignature } from "../scales";

export type Articulation = "staccato" | "tenuto" | "accent" | "marcato";
export type Dynamic = "pp" | "p" | "mf" | "f" | "ff";
export const DYNAMICS: Dynamic[] = ["pp", "p", "mf", "f", "ff"];

/** semicolcheias por compasso 4/4 */
export const MEASURE = 16;
export const BEAT = 4;

export interface PhraseEvent {
  /** semicolcheias desde o começo */
  on: number;
  dur: number;
  /** null = pausa */
  note: WrittenNote | null;
  art?: Articulation;
  /** apogiatura (nota pequena cortada, tocada logo antes) */
  grace?: WrittenNote;
  /** marca de dinâmica embaixo da nota */
  dynamic?: Dynamic;
  /** texto em cima da pauta, a partir desta nota (digitação, posição da vara, "Grupo A") */
  label?: string;
  /** tremolo: traços na haste (1 = colcheias, 2 = semicolcheias, 3 = o mais rápido possível) */
  tremolo?: Tremolo;
  /** trinado ("tr" e linha ondulada em cima): a nota de cima, que reveza rápido com a principal */
  trill?: WrittenNote;
  /** vibrato (linha ondulada em cima): ondas por tempo; 0 = livre */
  vibrato?: number;
}

export interface Tremolo {
  strokes: 1 | 2 | 3;
  /** tremolo entre duas notas: a segunda, que reveza com a principal (cada uma escrita com metade do valor) */
  alt?: WrittenNote;
}

/** de uma nota a outra (índices em `events`, inclusive) */
export type Span = [from: number, to: number];

export interface Hairpin {
  from: number;
  to: number;
  /** a dinâmica a que se chega no fim da última nota */
  end: Dynamic;
}

export interface Phrase {
  measures: number;
  events: PhraseEvent[];
  signature: KeySignature;
  /** ligaduras (legato); entre duas notas iguais é ligadura de prolongamento */
  slurs: Span[];
  hairpins: Hairpin[];
  /** glissando da nota `from` até a seguinte `to` */
  glissandos: Span[];
}

export type Item = Omit<PhraseEvent, "on">;

/** as pausas que completam o compasso a partir de `pos` (até o próximo tempo, depois tempos e mínima) */
export function restsFrom(pos: number): { on: number; dur: number }[] {
  const out: { on: number; dur: number }[] = [];
  const end = Math.ceil(pos / MEASURE) * MEASURE;
  let p = pos;
  while (p < end) {
    const inMeasure = p % MEASURE;
    let dur: number;
    if (inMeasure === 0) dur = 16;
    else if (p % 2) dur = 1;
    else if (p % BEAT) dur = 2;
    else if (inMeasure === 8 && end - p >= 8) dur = 8;
    else dur = 4;
    dur = Math.min(dur, end - p);
    out.push({ on: p, dur });
    p += dur;
  }
  return out;
}

/** monta a frase com os itens um depois do outro (cortando o que passaria da barra), completando o último compasso com pausas */
export function phrase(
  items: Item[],
  signature: KeySignature,
  marks: Partial<Pick<Phrase, "slurs" | "hairpins" | "glissandos">> = {},
): Phrase {
  const events: PhraseEvent[] = [];
  let on = 0;
  for (const it of items) {
    // uma nota longa no fim do compasso não atravessa a barra: fica com o que sobra dele
    const dur = Math.min(it.dur, MEASURE - (on % MEASURE));
    events.push({ ...it, on, dur });
    on += dur;
  }
  for (const r of restsFrom(on)) events.push({ ...r, note: null });
  return {
    measures: Math.max(1, Math.ceil(on / MEASURE)),
    events,
    signature,
    slurs: marks.slurs ?? [],
    hairpins: marks.hairpins ?? [],
    glissandos: marks.glissandos ?? [],
  };
}

/** o acidente que a armadura dá para a letra */
export function signatureAcc(sig: KeySignature, letter: number): Accidental {
  return sig.steps.some((st) => (((st + 2) % 7) + 7) % 7 === letter) ? sig.acc : 0;
}

/**
 * O acidente a desenhar em cada nota (e em cada apogiatura): só quando a nota foge da armadura ou do
 * que já valeu antes no mesmo compasso; 0 = bequadro, null = nada.
 */
export function displayAccidentals(p: Phrase): {
  main: (Accidental | null)[];
  grace: (Accidental | null)[];
  alt: (Accidental | null)[];
} {
  const main: (Accidental | null)[] = [];
  const grace: (Accidental | null)[] = [];
  const alt: (Accidental | null)[] = [];
  let measure = -1;
  let seen = new Map<number, Accidental>();
  const check = (n: WrittenNote): Accidental | null => {
    const expected = seen.get(n.step) ?? signatureAcc(p.signature, n.letter);
    seen.set(n.step, n.acc);
    return n.acc === expected ? null : n.acc;
  };
  for (const e of p.events) {
    const m = Math.floor(e.on / MEASURE);
    if (m !== measure) {
      measure = m;
      seen = new Map();
    }
    grace.push(e.grace ? check(e.grace) : null);
    main.push(e.note ? check(e.note) : null);
    alt.push(e.tremolo?.alt ? check(e.tremolo.alt) : null);
  }
  return { main, grace, alt };
}

// ---------- o exemplo tocado ----------

/** volume de cada dinâmica (o timbre também abre com o volume) */
export const DYNAMIC_GAIN: Record<Dynamic, number> = { pp: 0.12, p: 0.24, mf: 0.42, f: 0.68, ff: 1 };

export interface WindPoint {
  /** segundos desde o começo da sequência */
  at: number;
  midi: number;
  /** escorrega da altura anterior até esta (glissando) */
  slide?: boolean;
}

/** uma emissão de ar: uma nota, ou várias ligadas sem novo ataque */
export interface WindNote {
  start: number;
  end: number;
  /** segundos até o volume cheio */
  attack: number;
  /** quanto o ataque passa do volume (acento, marcato) */
  accent: number;
  pitch: WindPoint[];
  /** volume ao longo da nota (rampas entre os pontos) */
  gain: { at: number; value: number }[];
  /**
   * vibrato pedido na frase (a partir de `start`, em segundos); null = reto de propósito (a frase
   * pratica o vibrato e esta nota não tem); ausente = o jeito natural do timbre
   */
  vibrato?: { start: number; rate: number; cents: number } | null;
}

/** ondas por segundo do vibrato "livre" e a largura (cents para cada lado) do exemplo */
export const FREE_VIBRATO = 5.5;
export const VIBRATO_CENTS = 22;

/** repetições por tempo do tremolo: 1 traço = colcheias, 2 = semicolcheias, 3 = o mais rápido (até ~10 por segundo) */
/** notas por tempo do trinado: perto de 8 por segundo, sempre no tempo */
export const trillPerBeat = (bpm: number) => Math.max(4, Math.round((8 * 60) / bpm));

export const tremoloPerBeat = (strokes: 1 | 2 | 3, bpm: number) =>
  strokes === 1 ? 2 : strokes === 2 ? 4 : bpm <= 75 ? 8 : 6;

/** quanto do valor a nota soa, pela articulação */
function lengthOf(e: PhraseEvent, sixteenth: number): number {
  const v = e.dur * sixteenth;
  switch (e.art) {
    case "staccato":
      return Math.min(v * 0.45, 0.3);
    case "marcato":
      return v * 0.72;
    case "accent":
      return v * 0.86;
    case "tenuto":
      return v * 0.98;
    default:
      return v * 0.9;
  }
}

const GRACE = 0.075;

/**
 * O exemplo da frase: tempos em segundos (`lead` tempos de contagem antes) e altura de concerto
 * (`transpose` = semitons da nota escrita até o som).
 */
export function perform(
  p: Phrase,
  { bpm, transpose, lead = 0 }: { bpm: number; transpose: number; lead?: number },
) {
  const sixteenth = 60 / bpm / BEAT;
  const time = (pos: number) => (lead * BEAT + pos) * sixteenth;
  const notes = p.events.map((e, i) => [e, i] as const).filter(([e]) => e.note);
  const indexOf = new Map(notes.map(([, i], k) => [i, k]));

  // a dinâmica em cada ponto (em semicolcheias), com as rampas dos crescendos
  const marks = p.events.filter((e) => e.dynamic).map((e) => [e.on, DYNAMIC_GAIN[e.dynamic!]] as const);
  const base = (pos: number) => {
    let v = DYNAMIC_GAIN.mf;
    for (const [at, g] of marks) if (at <= pos) v = g;
    return v;
  };
  const level = (pos: number) => {
    for (const h of p.hairpins) {
      const a = p.events[h.from]!.on;
      const b = p.events[h.to]!.on + p.events[h.to]!.dur;
      if (pos >= a && pos <= b) {
        const from = base(a);
        return from + ((DYNAMIC_GAIN[h.end] - from) * (pos - a)) / (b - a);
      }
    }
    return base(pos);
  };

  // notas que seguem ligadas à próxima (sem novo ataque) e as que chegam escorregando
  const joined = new Set<number>();
  const slides = new Set<number>();
  for (const [a, b] of p.slurs)
    for (const [, i] of notes) if (i >= a && i < b && indexOf.has(i)) joined.add(indexOf.get(i)!);
  for (const [a, b] of p.glissandos) {
    joined.add(indexOf.get(a)!);
    slides.add(indexOf.get(b)!);
  }

  const practicesVibrato = p.events.some((e) => e.vibrato !== undefined);
  const out: WindNote[] = [];
  for (let k = 0; k < notes.length;) {
    let last = k;
    while (joined.has(last) && last + 1 < notes.length) last++;
    const group = notes.slice(k, last + 1).map(([e]) => e);
    const first = group[0]!;
    const final = group.at(-1)!;
    const start = time(first.on);
    const end = time(final.on) + lengthOf(final, sixteenth);
    if (group.length === 1 && first.trill) {
      out.push(
        trillNote(first, { start, end: time(first.on + first.dur), bpm, transpose, gain: level(first.on) }),
      );
      k = last + 1;
      continue;
    }
    if (group.length === 1 && first.tremolo) {
      out.push(
        ...tremoloNotes(first, {
          start,
          end: time(first.on + first.dur),
          bpm,
          transpose,
          gain: level(first.on),
        }),
      );
      k = last + 1;
      continue;
    }
    const vib = group.find((e) => e.vibrato !== undefined);
    const pitch: WindPoint[] = [];
    if (first.grace) pitch.push({ at: start - GRACE, midi: first.grace.midi + transpose });
    group.forEach((e, j) => {
      const midi = e.note!.midi + transpose;
      if (slides.has(k + j)) {
        pitch.push({ at: time(e.on), midi, slide: true });
      } else {
        pitch.push({ at: time(e.on), midi });
      }
      // o glissando sai da nota depois de segurá-la um pouco
      if (joined.has(k + j) && slides.has(k + j + 1))
        pitch.push({ at: time(e.on) + e.dur * sixteenth * 0.4, midi });
    });
    const gain: { at: number; value: number }[] = [];
    for (const e of group) {
      // mudança de dinâmica no meio da ligadura: degrau, não rampa
      if (gain.length) gain.push({ at: time(e.on) - 0.01, value: level(e.on - 0.01) });
      gain.push({ at: time(e.on), value: level(e.on) });
    }
    gain.push({ at: end, value: level(final.on + (end - time(final.on)) / sixteenth) });
    out.push({
      start: first.grace ? start - GRACE : start,
      end,
      attack:
        first.art === "staccato" ? 0.012 : first.art === "marcato" || first.art === "accent" ? 0.008 : 0.03,
      accent: first.art === "marcato" ? 1 : first.art === "accent" ? 0.7 : 0,
      pitch,
      gain,
      ...(vib
        ? {
            vibrato: {
              start: time(vib.on),
              rate: vib.vibrato ? (vib.vibrato * bpm) / 60 : FREE_VIBRATO,
              cents: VIBRATO_CENTS,
            },
          }
        : practicesVibrato
          ? { vibrato: null }
          : {}),
    });
    k = last + 1;
  }
  return out;
}

/** trinado: um sopro só, começando na nota principal e revezando com a de cima até o fim */
function trillNote(
  e: PhraseEvent,
  {
    start,
    end,
    bpm,
    transpose,
    gain,
  }: { start: number; end: number; bpm: number; transpose: number; gain: number },
): WindNote {
  const step = 60 / bpm / trillPerBeat(bpm);
  const count = Math.max(2, Math.round((end - start) / step));
  const main = e.note!.midi + transpose;
  const upper = e.trill!.midi + transpose;
  // termina na principal (número ímpar de notas)
  const n = count % 2 ? count : count - 1;
  return {
    start,
    end: end - step * 0.6,
    attack: 0.03,
    accent: 0,
    pitch: Array.from({ length: n }, (_, i) => ({ at: start + i * step, midi: i % 2 ? upper : main })),
    gain: [
      { at: start, value: gain },
      { at: end, value: gain },
    ],
    vibrato: null,
  };
}

/**
 * Tremolo: na mesma nota, uma língua para cada repetição (notas curtas uma atrás da outra); entre
 * duas notas, um sopro só revezando as alturas.
 */
function tremoloNotes(
  e: PhraseEvent,
  {
    start,
    end,
    bpm,
    transpose,
    gain,
  }: { start: number; end: number; bpm: number; transpose: number; gain: number },
): WindNote[] {
  const t = e.tremolo!;
  const step = 60 / bpm / tremoloPerBeat(t.strokes, bpm);
  const count = Math.max(1, Math.round((end - start) / step));
  const main = e.note!.midi + transpose;
  if (t.alt) {
    const alt = t.alt.midi + transpose;
    return [
      {
        start,
        end: end - step * 0.2,
        attack: 0.03,
        accent: 0,
        pitch: Array.from({ length: count }, (_, i) => ({ at: start + i * step, midi: i % 2 ? alt : main })),
        gain: [
          { at: start, value: gain },
          { at: end, value: gain },
        ],
        vibrato: null,
      },
    ];
  }
  return Array.from({ length: count }, (_, i) => {
    const s = start + i * step;
    const len = step * 0.8;
    return {
      start: s,
      end: s + len,
      attack: 0.008,
      accent: 0,
      pitch: [{ at: s, midi: main }],
      gain: [
        { at: s, value: gain },
        { at: s + len, value: gain },
      ],
      vibrato: null,
    };
  });
}

/** quanto dura a frase, em tempos */
export const beatsOf = (p: Phrase) => (p.measures * MEASURE) / BEAT;
