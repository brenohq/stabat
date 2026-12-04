/**
 * Ensaio de naipes: músicos do mesmo instrumento tocando juntos. Cada atividade monta uma frase curta
 * escrita para o naipe (na tonalidade escolhida, dentro da extensão confortável do instrumento), que a
 * caixa toca como exemplo antes de o naipe tocar. Toda atividade sorteia variações dentro do que ela
 * pratica ("Outro"). Puro: o sorteio (random) vem de fora.
 */
import { rangeOf, type StudyInstrument } from "../../fingering/instruments";
import type { RhythmLevel } from "../../games/rhythm/cells";
import { LEVEL_NAMES } from "../../games/rhythm/cells";
import { noteFrom, parseNote, type WrittenNote } from "../notes";
import type { KeySignature } from "../scales";
import { spellFrom, rhythmExercise } from "../ear/exercises";
import {
  concertTonic,
  degreeNote,
  groupOf,
  shiftOctave,
  transposeNote,
  writtenSignature,
  type ConcertKey,
} from "../ear/transposition";
import { phrase, type Articulation, type Dynamic, type Item, type Phrase, type Span } from "./phrase";

type Random = () => number;

export interface SectionalContext {
  inst: StudyInstrument;
  key: ConcertKey;
}

export interface StationOption {
  id: string;
  label: string;
  values: { id: string; label: string }[];
}

export interface SectionalStation {
  /** ?atividade=<id> */
  id: string;
  title: string;
  summary: string;
  howTo: string;
  options: StationOption[];
  /** usa a tonalidade escolhida (a cromática não usa) */
  usesKey: boolean;
  build(ctx: SectionalContext, choice: Record<string, string>, random: Random): Phrase;
}

// ---------- a extensão e a tonalidade do naipe ----------

/** a região confortável (escrita) de um iniciante: o meio da extensão, sem os extremos */
export function comfortOf(inst: StudyInstrument): [number, number] {
  const [low, high] = rangeOf(inst);
  return [Math.max(low, 57), Math.min(high, 79)];
}

/** a tônica escrita do naipe: a oitava mais grave em que a escala inteira cabe na região confortável */
export function writtenTonic(inst: StudyInstrument, key: ConcertKey): WrittenNote {
  const [lo, hi] = comfortOf(inst);
  const [rlo, rhi] = rangeOf(inst);
  const t = transposeNote(concertTonic(key), groupOf(inst));
  let best = t;
  let bestScore = Infinity;
  for (let k = -3; k <= 3; k++) {
    const n = shiftOctave(t, k);
    const out = Math.max(0, lo - n.midi) + Math.max(0, n.midi + 12 - hi);
    const outside = Math.max(0, rlo - n.midi) + Math.max(0, n.midi + 12 - rhi);
    const score = outside * 10000 + out * 100 + (n.midi - lo);
    if (score < bestScore) {
      bestScore = score;
      best = n;
    }
  }
  return best;
}

export const signatureOf = (ctx: SectionalContext): KeySignature =>
  writtenSignature(ctx.key, groupOf(ctx.inst));

/** o nome da tonalidade escrita para o naipe ("Dó" para o trompete em Si♭ de concerto) */
export const writtenKeyName = (inst: StudyInstrument, key: ConcertKey) => writtenTonic(inst, key).name;

const scale = (ctx: SectionalContext) => {
  const t = writtenTonic(ctx.inst, ctx.key);
  return (d: number) => degreeNote(t, "major", d);
};

/** as notas da escala (todas as oitavas) entre `lo` e `hi` (MIDI escrito), da mais grave à mais aguda */
function scaleBetween(ctx: SectionalContext, lo: number, hi: number): WrittenNote[] {
  const deg = scale(ctx);
  const out: WrittenNote[] = [];
  for (let d = -21; d <= 28; d++) {
    const n = deg(d);
    if (n.midi >= lo && n.midi <= hi) out.push(n);
  }
  return out;
}

const pick = <T>(xs: readonly T[], random: Random): T => xs[Math.floor(random() * xs.length)]!;

const notes = (ns: WrittenNote[], dur: number, extra: Omit<Item, "note" | "dur"> = {}): Item[] =>
  ns.map((note) => ({ note, dur, ...extra }));

/** a última nota vale `dur` (fecha a frase) */
const closing = (items: Item[], dur: number): Item[] =>
  items.map((it, i) => (i === items.length - 1 ? { ...it, dur } : it));

const all = (n: number): Span => [0, n - 1];

/** os graus da escala (−7 a 14) cuja nota fica entre `lo` e `hi` (MIDI escrito) */
function degreesIn(ctx: SectionalContext, [lo, hi]: [number, number]): number[] {
  const deg = scale(ctx);
  const out: number[] = [];
  for (let d = -7; d <= 14; d++) if (deg(d).midi >= lo && deg(d).midi <= hi) out.push(d);
  return out;
}

/** um passeio pelos graus de `pool`: nunca repete a nota de antes e pula no máximo `leap` graus */
function walk(random: Random, count: number, pool: number[], leap: number, starts = pool): number[] {
  const first = starts.filter((d) => pool.includes(d));
  const out = [pick(first.length ? first : pool, random)];
  while (out.length < count) {
    const prev = out.at(-1)!;
    let options: number[] = [];
    for (let l = leap; !options.length && l <= 14; l++)
      options = pool.filter((d) => d !== prev && Math.abs(d - prev) <= l);
    out.push(pick(options, random));
  }
  return out;
}

const CHORD = [0, 2, 4];
const isChordTone = (d: number, root = 0) => CHORD.includes((((d - root) % 7) + 7) % 7);

/** a nota do acorde da tônica mais perto de `d` (para fechar a frase) */
const closestChordTone = (d: number, pool: number[]) =>
  pool.filter((x) => isChordTone(x)).sort((a, b) => Math.abs(a - d) - Math.abs(b - d))[0] ?? d;

/** a terça menor no lugar da maior (mesma letra, meio tom abaixo) */
const minorThird = (n: WrittenNote) => spellFrom(n, 0, -1) ?? n;

// ---------- as atividades ----------

const RHYTHM_OPTION = (values: [string, string][]): StationOption => ({
  id: "ritmo",
  label: "Ritmo",
  values: values.map(([id, label]) => ({ id, label })),
});

const ARTICULATIONS: Record<string, Articulation | "legato" | "mixed"> = {
  legato: "legato",
  staccato: "staccato",
  tenuto: "tenuto",
  acento: "accent",
  marcato: "marcato",
  misturadas: "mixed",
};

/** uma frase de graus da escala sobre o ritmo sorteado (andando de grau, com saltos pequenos) */
function melodyFor(
  count: number,
  level: RhythmLevel,
  random: Random,
  fits: (d: number) => boolean,
): number[] {
  const [wantLow, wantHigh, leap] =
    level <= 2 ? [0, 4, 1] : level === 3 ? [0, 4, 2] : level === 4 ? [-3, 7, 2] : [0, 7, 1];
  // sem passar da extensão do instrumento
  let low = wantLow;
  while (!fits(low)) low++;
  let high = wantHigh;
  while (!fits(high)) high--;
  const out = [
    pick(
      [0, 2, 4].filter((d) => d >= low && d <= high),
      random,
    ),
  ];
  while (out.length < count) {
    const prev = out.at(-1)!;
    const options: number[] = [];
    for (let d = low; d <= high; d++) if (d !== prev && Math.abs(d - prev) <= leap) options.push(d);
    out.push(pick(options, random));
  }
  // termina na tônica (ou na oitava), chegando de grau quando dá
  if (count > 1) out[count - 1] = Math.abs(out[count - 2]! - 7) < Math.abs(out[count - 2]!) ? 7 : 0;
  if (out[count - 1] === 7 && high < 7) out[count - 1] = 0;
  return out;
}

/** a escrita da cromática: sustenidos subindo, bemóis descendo */
export function chromaticSpell(midi: number, up: boolean): WrittenNote {
  const pc = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  const WHITE: Record<number, number> = { 0: 0, 2: 1, 4: 2, 5: 3, 7: 4, 9: 5, 11: 6 };
  if (pc in WHITE) return noteFrom(WHITE[pc]!, 0, octave);
  return up ? noteFrom(WHITE[pc - 1]!, 1, octave) : noteFrom(WHITE[pc + 1]!, -1, octave);
}

/** desenhos de arpejo em graus (0 = tônica, 7 = oitava, −3 = a 5ª de baixo) */
const ARPEGGIOS_QUARTERS = [
  [0, 2, 4, 7, 4, 2, 0],
  [7, 4, 2, 0, 2, 4, 7],
  [0, 2, 4, 2, 4, 7, 0],
  [0, 4, 2, 7, 4, 2, 0],
  [-3, 0, 2, 4, 2, 0, -3],
  [2, 4, 7, 4, 2, 0, 0],
];
const ARPEGGIOS_EIGHTHS = [
  [0, 2, 4, 7, 4, 2, 0, 2, 4, 7, 4, 2, 0],
  [7, 4, 2, 0, 2, 4, 7, 4, 2, 0, 2, 4, 7],
  [0, 2, 4, 2, 4, 7, 4, 7, 4, 2, 4, 2, 0],
  [0, 4, 2, 4, 7, 4, 2, 7, 4, 2, 4, 2, 0],
  [-3, 0, 2, 4, 2, 0, -3, 0, 2, 4, 2, 0, -3],
];

// ---------- ligaduras de harmônicos ----------

/**
 * A série harmônica escrita (clave de sol, parciais 2, 3, 4, 5, 6 e 8) de cada combinação de pistões,
 * da aberta à 1-2-3; no trombone, as posições da vara 1ª a 7ª.
 */
export const HARMONIC_SERIES: { valves: string; slide: string; notes: string[] }[] = [
  { valves: "0", slide: "1ª pos.", notes: ["C4", "G4", "C5", "E5", "G5", "C6"] },
  { valves: "2", slide: "2ª pos.", notes: ["B3", "F#4", "B4", "D#5", "F#5", "B5"] },
  { valves: "1", slide: "3ª pos.", notes: ["Bb3", "F4", "Bb4", "D5", "F5", "Bb5"] },
  { valves: "1-2", slide: "4ª pos.", notes: ["A3", "E4", "A4", "C#5", "E5", "A5"] },
  { valves: "2-3", slide: "5ª pos.", notes: ["Ab3", "Eb4", "Ab4", "C5", "Eb5", "Ab5"] },
  { valves: "1-3", slide: "6ª pos.", notes: ["G3", "D4", "G4", "B4", "D5", "G5"] },
  { valves: "1-2-3", slide: "7ª pos.", notes: ["F#3", "C#4", "F#4", "A#4", "C#5", "F#5"] },
];

/**
 * As madeiras: a mesma digitação em dois registros (a nota de baixo e a de cima, em MIDI escrito).
 * Sax: chave de oitava (Ré4 a Sol4); clarinete: chave de registro, uma 12ª acima (Mi3 a Dó4); flauta
 * doce: o polegar entreaberto, só onde a digitação de cima é a mesma (Mi, Sol e Lá).
 */
export function registerPairs(inst: StudyInstrument): [number, number][] {
  const [, hi] = rangeOf(inst);
  const pairs: [number, number][] =
    inst.mechanism === "clarinet"
      ? [52, 53, 55, 57, 58, 59, 60].map((m) => [m, m + 19])
      : inst.mechanism === "recorder"
        ? [64, 67, 69].map((m) => [m, m + 12])
        : [62, 63, 64, 65, 66, 67].map((m) => [m, m + 12]);
  return pairs.filter(([, top]) => top <= Math.min(hi, 81));
}

const isBrass = (inst: StudyInstrument) => inst.mechanism === "valves" || inst.mechanism === "slide";

// ---------- síncope e contratempo ----------

/** células de meio compasso (semicolcheias; negativo = pausa) */
const OFFBEAT_CELLS = [
  [-2, 2, -2, 2],
  [4, -2, 2],
  [-2, 2, 4],
  [-2, 2, 2, 2],
];
const SYNCOPE_CELL = [2, 4, 2];
const PLAIN_CELLS = [[4, 4], [2, 2, 4], [4, 2, 2], [8]];
/** síncopes de compasso inteiro: semínima-mínima-semínima e colcheia-semínimas-colcheia */
const LONG_SYNCOPES = [
  [4, 8, 4],
  [2, 4, 4, 4, 2],
];

function syncopeMeasure(kind: string, random: Random): number[] {
  if (kind === "misturado") kind = pick(["contratempo", "sincope", "sincope-longa"], random);
  if (kind === "sincope-longa") return pick(LONG_SYNCOPES, random);
  const main = kind === "sincope" ? SYNCOPE_CELL : pick(OFFBEAT_CELLS, random);
  const other = pick(
    [...PLAIN_CELLS, kind === "sincope" ? SYNCOPE_CELL : pick(OFFBEAT_CELLS, random)],
    random,
  );
  return random() < 0.5 ? [...main, ...other] : [...other, ...main];
}

/** os valores (com pausas) e a melodia de graus por cima: termina numa nota longa na tônica */
function rhythmMelody(ctx: SectionalContext, durs: number[], level: RhythmLevel, random: Random): Item[] {
  const deg = scale(ctx);
  const [lo, hi] = rangeOf(ctx.inst);
  const sounding = durs.filter((d) => d > 0).length;
  const degrees = melodyFor(sounding, level, random, (d) => deg(d).midi >= lo && deg(d).midi <= hi);
  let k = 0;
  return durs.map((d) => ({ note: d < 0 ? null : deg(degrees[k++]!), dur: Math.abs(d) }));
}

export const STATIONS: SectionalStation[] = [
  {
    id: "notas-longas",
    title: "Notas longas",
    summary: "Uma nota segura por todos: um som só, como se fosse um instrumento.",
    howTo:
      "Respirem juntos no tempo antes do 1 e entrem no mesmo instante. Segurem o compasso inteiro sem deixar o som cair e escutem o vizinho: se ouvir o “uá-uá”, alguém está desafinado.",
    options: [
      {
        id: "notas",
        label: "Notas",
        values: [
          { id: "uma", label: "Uma nota" },
          { id: "duas", label: "Duas notas" },
          { id: "acorde", label: "Acorde" },
        ],
      },
    ],
    usesKey: true,
    build(ctx, choice, random) {
      const deg = scale(ctx);
      const pool = degreesIn(ctx, comfortOf(ctx.inst));
      // um acorde da tonalidade (I, IV ou V), com as notas que cabem na região confortável
      const root = pick([0, 3, 4], random);
      const tones = pool.filter((d) => isChordTone(d, root));
      let ds: number[];
      if (choice.notas === "acorde") {
        const start = pick(
          tones.filter((d) => tones.filter((x) => x >= d).length >= 4),
          random,
        );
        ds = tones.filter((d) => d >= start).slice(0, 4);
        if (random() < 0.5) ds.reverse();
      } else if (choice.notas === "duas") {
        const a = pick(tones, random);
        ds = [
          a,
          pick(
            tones.filter((d) => d !== a && Math.abs(d - a) <= 7),
            random,
          ),
        ];
      } else {
        const d = pick(
          pool.filter((x) => x >= 0 && x <= 7),
          random,
        );
        ds = [d, d];
      }
      const items = notes(ds.map(deg), 16);
      items[0] = { ...items[0]!, dynamic: "mf" };
      return phrase(items, signatureOf(ctx));
    },
  },
  {
    id: "harmonicos",
    title: "Ligaduras de harmônicos",
    summary: "Notas diferentes com a mesma digitação, ligadas: quem muda a nota é o lábio e o ar.",
    howTo:
      "Metais: a digitação (ou a posição da vara) fica escrita em cima de cada compasso e não muda dentro dele; subam e desçam só com o ar e o lábio, sem língua, sem apertar o bocal. Ar mais rápido para subir, a boca aberta (“uô–iê”) ajuda. Madeiras: a mesma ideia com a mesma digitação; muda só a chave de oitava (sax), a chave de registro (clarinete) ou o polegar entreaberto (flauta doce), e a nota de cima tem que sair sem estalo.",
    options: [
      {
        id: "notas",
        label: "Notas (metais)",
        values: [
          { id: "duas", label: "Duas vizinhas" },
          { id: "tres", label: "Três" },
        ],
      },
      RHYTHM_OPTION([
        ["seminimas", "Semínimas"],
        ["colcheias", "Colcheias"],
      ]),
    ],
    usesKey: false,
    build(ctx, choice, random) {
      const eighths = choice.ritmo === "colcheias";
      const unit = eighths ? 2 : 4;
      const per = 16 / unit;
      const items: Item[] = [];
      const slurs: Span[] = [];
      /** um compasso ligado, repetindo o desenho até encher */
      const measure = (shape: WrittenNote[], label?: string) => {
        const start = items.length;
        for (let i = 0; i < per; i++) items.push({ note: shape[i % shape.length]!, dur: unit });
        if (label) items[start] = { ...items[start]!, label };
        slurs.push([start, items.length - 1]);
      };
      if (isBrass(ctx.inst)) {
        const [lo, hi] = comfortOf(ctx.inst);
        const size = choice.notas === "tres" ? 3 : 2;
        // três combinações seguidas (descendo de meio em meio tom) e o mesmo parcial em todas
        const options: [number, number][] = [];
        for (let c = 0; c + 2 < HARMONIC_SERIES.length; c++)
          for (let pt = 0; pt + size <= 6; pt++) {
            const fits = [c, c + 1, c + 2].every((cc) =>
              HARMONIC_SERIES[cc]!.notes.slice(pt, pt + size).every((id) => {
                const m = parseNote(id).midi;
                return m >= lo && m <= hi;
              }),
            );
            if (fits) options.push([c, pt]);
          }
        const [c0, pt] = pick(options, random);
        for (let c = c0; c < c0 + 3; c++) {
          const h = HARMONIC_SERIES[c]!;
          const ns = h.notes.slice(pt, pt + size).map(parseNote);
          const shape =
            size === 3 ? [ns[0]!, ns[1]!, ns[2]!, ns[1]!] : random() < 0.5 ? ns : [ns[1]!, ns[0]!];
          measure(shape, ctx.inst.mechanism === "slide" ? h.slide : h.valves);
        }
        items.push({ note: parseNote(HARMONIC_SERIES[c0]!.notes[pt]!), dur: 16 });
      } else {
        // três notas diferentes, cada uma com a sua de cima (mesma digitação)
        const pairs = [...registerPairs(ctx.inst)];
        const chosen: [number, number][] = [];
        while (chosen.length < 3) chosen.push(pairs.splice(Math.floor(random() * pairs.length), 1)[0]!);
        for (const [low, high] of chosen) {
          const a = chromaticSpell(low, true);
          const b = chromaticSpell(high, true);
          measure(random() < 0.5 ? [a, b] : [b, a]);
        }
        items.push({ note: chromaticSpell(chosen[0]![0], true), dur: 16 });
      }
      items[0] = { ...items[0]!, dynamic: "mf" };
      return phrase(items, { acc: 0, steps: [] }, { slurs });
    },
  },
  {
    id: "dois-compassos",
    title: "Dois compassos juntos",
    summary: "Uma frase de dois compassos, do ritmo mais simples às semicolcheias.",
    howTo:
      "Leiam em silêncio contando junto com o metrônomo, ouçam o exemplo e toquem todos no compasso seguinte. O objetivo é soar como um só: mesma entrada, mesmo fim de nota.",
    options: [
      {
        id: "nivel",
        label: "Nível",
        values: ([1, 2, 3, 4, 5] as const).map((l) => ({ id: String(l), label: `${l} · ${LEVEL_NAMES[l]}` })),
      },
    ],
    usesKey: true,
    build(ctx, choice, random) {
      const level = Number(choice.nivel ?? 1) as RhythmLevel;
      const ex = rhythmExercise(level, random);
      const sounding = ex.events.filter((e) => !e.rest);
      const deg = scale(ctx);
      const [lo, hi] = rangeOf(ctx.inst);
      const degrees = melodyFor(
        sounding.length,
        level,
        random,
        (d) => deg(d).midi >= lo && deg(d).midi <= hi,
      );
      let k = 0;
      const items: Item[] = ex.events.map((e) => ({ note: e.rest ? null : deg(degrees[k++]!), dur: e.dur }));
      items[0] = { ...items[0]!, dynamic: "mf" };
      return phrase(items, signatureOf(ctx));
    },
  },
  {
    id: "sincope",
    title: "Síncope e contratempo",
    summary: "Notas fora do tempo: depois da pausa, no “e”, e as que atravessam o tempo.",
    howTo:
      "Contem em voz baixa “1 e 2 e 3 e 4 e” antes de tocar e batam o pé só nos números: a nota do contratempo cai quando o pé sobe. Na síncope, a nota longa começa no “e” e passa por cima do tempo seguinte: segurem o valor inteiro, sem cortar no tempo. Ninguém adianta a nota depois da pausa.",
    options: [
      {
        id: "tipo",
        label: "Ritmo",
        values: [
          { id: "contratempo", label: "Contratempo" },
          { id: "sincope", label: "Síncope (colcheia)" },
          { id: "sincope-longa", label: "Síncope (semínima)" },
          { id: "misturado", label: "Misturado" },
        ],
      },
    ],
    usesKey: true,
    build(ctx, choice, random) {
      const kind = choice.tipo ?? "contratempo";
      const durs = [...syncopeMeasure(kind, random), ...syncopeMeasure(kind, random), 16];
      const items = rhythmMelody(ctx, durs, 4, random);
      items[0] = { ...items[0]!, dynamic: "mf" };
      return phrase(items, signatureOf(ctx));
    },
  },
  {
    id: "pergunta-resposta",
    title: "Pergunta e resposta",
    summary: "Metade do naipe pergunta, a outra metade responde, sem parar o tempo.",
    howTo:
      "Dividam o naipe em dois grupos (A e B). O grupo A toca a pergunta, que termina “em aberto”; o B entra no tempo certo com a resposta, que termina na tônica. Ninguém espera o outro respirar: o metrônomo continua. Depois troquem os papéis.",
    options: [
      {
        id: "tamanho",
        label: "Tamanho",
        values: [
          { id: "1", label: "1 compasso cada" },
          { id: "2", label: "2 compassos cada" },
        ],
      },
      {
        id: "nivel",
        label: "Nível",
        values: ([1, 2, 3, 4] as const).map((l) => ({ id: String(l), label: `${l} · ${LEVEL_NAMES[l]}` })),
      },
    ],
    usesKey: true,
    build(ctx, choice, random) {
      const level = Number(choice.nivel ?? 1) as RhythmLevel;
      const deg = scale(ctx);
      const [lo, hi] = rangeOf(ctx.inst);
      const fits = (d: number) => deg(d).midi >= lo && deg(d).midi <= hi;
      const durs = (ex: ReturnType<typeof rhythmExercise>, from: number, to: number) =>
        ex.events.filter((e) => e.on >= from && e.on < to).map((e) => (e.rest ? -e.dur : e.dur));
      const one = choice.tamanho !== "2";
      const sounds = (ds: number[]) => ds.filter((d) => d > 0).length >= 2;
      // a pergunta e a resposta precisam de notas (o sorteio pode dar um compasso só de pausas)
      let qDurs: number[] = [];
      let aDurs: number[] = [];
      for (let tries = 0; tries < 30 && !(sounds(qDurs) && sounds(aDurs)); tries++) {
        const ex = rhythmExercise(level, random);
        qDurs = one ? durs(ex, 0, 16) : durs(ex, 0, 32);
        aDurs = one ? durs(ex, 16, 32) : durs(rhythmExercise(level, random), 0, 32);
      }
      const question = rhythmMelody(ctx, qDurs, level, random);
      // a pergunta termina em aberto: na 2ª ou na 5ª da escala
      const lastQ = question.findLastIndex((it) => it.note);
      if (lastQ >= 0) question[lastQ] = { ...question[lastQ]!, note: deg(pick([1, 4].filter(fits), random)) };
      const answer = rhythmMelody(ctx, aDurs, level, random);
      // a resposta fecha na tônica (mesmo quando tem uma nota só)
      const lastA = answer.findLastIndex((it) => it.note);
      if (lastA >= 0 && answer[lastA]!.note!.midi % 12 !== deg(0).midi % 12)
        answer[lastA] = { ...answer[lastA]!, note: deg(fits(7) && lastA > 0 ? 7 : 0) };
      question[0] = { ...question[0]!, label: "Grupo A", dynamic: "mf" };
      answer[0] = { ...answer[0]!, label: "Grupo B" };
      return phrase([...question, ...answer], signatureOf(ctx));
    },
  },
  {
    id: "articulacoes",
    title: "Articulações",
    summary: "A mesma frase em legato, staccato, tenuto, acento e marcato.",
    howTo:
      "Legato: uma só língua no começo e o ar sem parar. Staccato: notas curtas e leves, com espaço entre elas. Tenuto: cada nota no valor inteiro. Acento: começa mais forte e volta. Marcato: forte, curto e pesado. Ouçam o exemplo e imitem o comprimento das notas.",
    options: [
      {
        id: "articulacao",
        label: "Articulação",
        values: [
          { id: "legato", label: "Legato" },
          { id: "staccato", label: "Staccato" },
          { id: "tenuto", label: "Tenuto" },
          { id: "acento", label: "Acento" },
          { id: "marcato", label: "Marcato" },
          { id: "misturadas", label: "Liga 2, solta 2" },
        ],
      },
      RHYTHM_OPTION([
        ["seminimas", "Semínimas"],
        ["colcheias", "Colcheias"],
      ]),
    ],
    usesKey: true,
    build(ctx, choice, random) {
      const deg = scale(ctx);
      const art = ARTICULATIONS[choice.articulacao ?? "legato"] ?? "legato";
      const eighths = choice.ritmo === "colcheias";
      // uma frase de grau em grau (com saltos de terça), terminando numa nota do acorde
      const pool = degreesIn(ctx, comfortOf(ctx.inst)).filter((d) => d >= -2 && d <= 9);
      const ds = walk(random, eighths ? 13 : 7, pool, 2, [0, 2, 4]);
      ds[ds.length - 1] = closestChordTone(
        ds.at(-2)!,
        pool.filter((d) => d !== ds.at(-2)),
      );
      let items = closing(notes(ds.map(deg), eighths ? 2 : 4), 8);
      const slurs: Span[] = [];
      if (art === "legato") slurs.push(all(items.length));
      else if (art === "mixed") {
        // em cada grupo de 4: as duas primeiras ligadas, as duas outras soltas (staccato)
        items = items.map((it, i) => (i % 4 >= 2 && i < items.length - 1 ? { ...it, art: "staccato" } : it));
        for (let i = 0; i + 1 < items.length - 1; i += 4) slurs.push([i, i + 1]);
      } else
        items = items.map((it, i) =>
          art === "staccato" && i === items.length - 1 ? it : { ...it, art: art as Articulation },
        );
      items[0] = { ...items[0]!, dynamic: "mf" };
      return phrase(items, signatureOf(ctx), { slurs });
    },
  },
  {
    id: "glissando",
    title: "Glissando",
    summary: "Escorregar de uma nota para outra passando por todas as alturas do caminho.",
    howTo:
      "Trombone: a vara anda sem parar. Pistões: meio pistão e o lábio levando o som. Sax e clarinete: o lábio e os dedos deslizando. Segurem a primeira nota, escorreguem no fim dela e cheguem juntos na segunda.",
    options: [
      {
        id: "intervalo",
        label: "Distância",
        values: [
          { id: "3", label: "Terça" },
          { id: "5", label: "Quinta" },
          { id: "8", label: "Oitava" },
        ],
      },
      {
        id: "direcao",
        label: "Direção",
        values: [
          { id: "sobe", label: "Sobe" },
          { id: "desce", label: "Desce" },
          { id: "sobe-desce", label: "Sobe e desce" },
        ],
      },
    ],
    usesKey: true,
    build(ctx, choice, random) {
      const deg = scale(ctx);
      const gap = Number(choice.intervalo ?? 5) - 1;
      // a nota de baixo sorteada entre as que deixam o salto inteiro na região confortável
      const pool = degreesIn(ctx, comfortOf(ctx.inst));
      const from = pick(
        pool.filter((d) => pool.includes(d + gap)),
        random,
      );
      const a = deg(from);
      const b = deg(from + gap);
      const pairs =
        choice.direcao === "desce"
          ? [b, a, b, a]
          : choice.direcao === "sobe-desce"
            ? [a, b, b, a]
            : [a, b, a, b];
      const items = notes(pairs, 8);
      items[0] = { ...items[0]!, dynamic: "mf" };
      return phrase(items, signatureOf(ctx), {
        glissandos: [
          [0, 1],
          [2, 3],
        ],
      });
    },
  },
  {
    id: "apogiaturas",
    title: "Apogiaturas",
    summary: "Uma nota pequena e rápida logo antes da nota de verdade.",
    howTo:
      "A nota pequena entra antes do tempo, bem rápida, ligada à nota principal: a principal é que cai no tempo. Comecem devagar, quase como duas notas, e vão encurtando a pequena.",
    options: [
      {
        id: "tipo",
        label: "Nota pequena",
        values: [
          { id: "cima", label: "De cima" },
          { id: "baixo", label: "De baixo" },
          { id: "meio-tom", label: "Meio tom abaixo" },
        ],
      },
    ],
    usesKey: true,
    build(ctx, choice, random) {
      const deg = scale(ctx);
      // as notas principais andam pela região confortável; a pequena também precisa existir no instrumento
      const [lo, hi] = rangeOf(ctx.inst);
      const pool = degreesIn(ctx, comfortOf(ctx.inst)).filter(
        (d) => d >= -2 && d <= 9 && deg(d - 1).midi >= lo && deg(d + 1).midi <= hi,
      );
      const ds = walk(random, 5, pool, 2, [0, 2, 4]);
      const graceOf = (d: number): WrittenNote =>
        choice.tipo === "baixo"
          ? deg(d - 1)
          : choice.tipo === "meio-tom"
            ? (spellFrom(deg(d), -1, -1) ?? deg(d - 1))
            : deg(d + 1);
      const items = closing(
        ds.map((d) => ({ note: deg(d), dur: 4, grace: graceOf(d) })),
        8,
      );
      items[0] = { ...items[0]!, dynamic: "mf" };
      return phrase(items, signatureOf(ctx));
    },
  },
  {
    id: "trinado",
    title: "Trinado",
    summary: "A nota principal revezando bem rápido com a nota de cima, a vizinha da escala.",
    howTo:
      "O trinado começa na nota escrita e reveza com a de cima (a próxima da escala) até o fim do valor, num sopro só, sem língua no meio. Primeiro devagar e medido, em semicolcheias ligadas, para os dedos aprenderem o movimento; depois o mais rápido que der, com os dedos leves e perto das chaves (ou pistões). No trombone é o lábio que faz, nas notas agudas. Todos terminam juntos na nota principal.",
    options: [
      {
        id: "comeco",
        label: "Começo",
        values: [
          { id: "medido", label: "Medido, depois trinado" },
          { id: "trinado", label: "Só o trinado" },
        ],
      },
      RHYTHM_OPTION([
        ["minimas", "Mínimas"],
        ["semibreves", "Semibreves"],
      ]),
    ],
    usesKey: true,
    build(ctx, choice, random) {
      const deg = scale(ctx);
      const [, hi] = rangeOf(ctx.inst);
      // a nota de cima também precisa caber no instrumento
      const pool = degreesIn(ctx, comfortOf(ctx.inst)).filter(
        (d) => d >= -2 && d <= 9 && deg(d + 1).midi <= hi,
      );
      const long = choice.ritmo === "semibreves" ? 16 : 8;
      const measured = choice.comeco === "medido";
      // medido: as semicolcheias e o trinado no mesmo valor; até 3 compassos com a nota final
      const count = measured ? (long === 16 ? 1 : 2) : long === 16 ? 2 : 3;
      const ds = walk(random, count, pool, 2, [0, 2, 4]);
      const end = closestChordTone(
        ds.at(-1)!,
        pool.filter((d) => d !== ds.at(-1)),
      );
      const items: Item[] = [];
      const slurs: Span[] = [];
      for (const d of ds) {
        if (measured) {
          // a nota e a de cima em semicolcheias ligadas, e o trinado logo depois
          const start = items.length;
          for (let i = 0; i < long; i++) items.push({ note: deg(d + (i % 2)), dur: 1 });
          slurs.push([start, items.length - 1]);
        }
        items.push({ note: deg(d), dur: long, trill: deg(d + 1) });
      }
      // a nota final segura o último compasso inteiro
      items.push({ note: deg(end), dur: measured ? 16 : long });
      items[0] = { ...items[0]!, dynamic: "mf" };
      return phrase(items, signatureOf(ctx), { slurs });
    },
  },
  {
    id: "tremolo",
    title: "Tremolo",
    summary: "Uma nota repetida bem rápido, ou duas notas revezando, pelo valor inteiro da figura.",
    howTo:
      "Os traços na haste dizem a velocidade: um traço = colcheias, dois = semicolcheias, três = o mais rápido que der. Na mesma nota é a língua que repete (leve, perto dos dentes, o ar sempre ligado). Entre duas notas é um sopro só, com os dedos (ou o lábio, no trombone) revezando as notas. Comecem medido, contando, e só depois acelerem.",
    options: [
      {
        id: "tipo",
        label: "Tremolo",
        values: [
          { id: "mesma", label: "Na mesma nota" },
          { id: "duas", label: "Entre duas notas" },
        ],
      },
      {
        id: "tracos",
        label: "Velocidade",
        values: [
          { id: "1", label: "1 traço · colcheias" },
          { id: "2", label: "2 traços · semicolcheias" },
          { id: "3", label: "3 traços · rápido" },
        ],
      },
    ],
    usesKey: true,
    build(ctx, choice, random) {
      const deg = scale(ctx);
      const strokes = Number(choice.tracos ?? 2) as 1 | 2 | 3;
      const pool = degreesIn(ctx, comfortOf(ctx.inst)).filter((d) => d >= -2 && d <= 9);
      let items: Item[];
      if (choice.tipo === "duas") {
        // duas notas a uma terça (um compasso cada par) e, no fim, uma nota longa do acorde
        const lows = pool.filter((d) => pool.includes(d + 2));
        const ds = walk(random, 2, lows, 2, [0, 2, 4]);
        const end = closestChordTone(ds[1]!, pool);
        items = [
          ...ds.map((d) => ({ note: deg(d), dur: 16, tremolo: { strokes, alt: deg(d + 2) } })),
          { note: deg(end), dur: 16 },
        ];
      } else {
        // mínimas com tremolo andando pela escala; a última, sem tremolo, fecha no acorde
        const ds = walk(random, 4, pool, 2, [0, 2, 4]);
        ds[3] = closestChordTone(
          ds[2]!,
          pool.filter((d) => d !== ds[2]),
        );
        items = ds.map((d, i) => ({ note: deg(d), dur: 8, ...(i < 3 ? { tremolo: { strokes } } : {}) }));
      }
      items[0] = { ...items[0]!, dynamic: "mf" };
      return phrase(items, signatureOf(ctx));
    },
  },
  {
    id: "vibrato",
    title: "Vibrato",
    summary: "A nota longa ondulando de leve, com as ondas contadas no tempo.",
    howTo:
      "Comecem medindo: tantas ondas por tempo, junto com o metrônomo, e só depois deixem livre. Sax: o queixo sobe e desce de leve, como dizendo “iá-iá”. Metais: o lábio (ou a mão direita balançando de leve, no trompete) e, no trombone, a vara indo e voltando um pouquinho. Flauta doce: o ar pulsando, da barriga. Clarinete: na banda costuma tocar reto; experimente com o lábio, bem pouco. A nota não pode sair da afinação: a onda vai para os dois lados.",
    options: [
      {
        id: "ondas",
        label: "Ondas",
        values: [
          { id: "2", label: "2 por tempo" },
          { id: "3", label: "3 por tempo" },
          { id: "4", label: "4 por tempo" },
          { id: "livre", label: "Livre" },
        ],
      },
      {
        id: "entrada",
        label: "Começo",
        values: [
          { id: "reto", label: "Reto, depois vibrato" },
          { id: "sempre", label: "Vibrato o tempo todo" },
        ],
      },
    ],
    usesKey: true,
    build(ctx, choice, random) {
      const deg = scale(ctx);
      const waves = choice.ondas === "livre" ? 0 : Number(choice.ondas ?? 2);
      const pool = degreesIn(ctx, comfortOf(ctx.inst)).filter((d) => d >= -2 && d <= 9);
      // duas notas longas: uma da escala e, no fim, uma do acorde da tônica
      const first = pick(pool, random);
      const ds = [
        first,
        closestChordTone(
          first,
          pool.filter((d) => d !== first),
        ),
      ];
      if (choice.entrada === "sempre") {
        const items: Item[] = ds.map((d) => ({ note: deg(d), dur: 16, vibrato: waves }));
        items[0] = { ...items[0]!, dynamic: "mf" };
        return phrase(items, signatureOf(ctx));
      }
      // cada compasso: meio reto, meio com vibrato, ligados (a mesma nota, sem nova língua)
      const items: Item[] = ds.flatMap((d) => [
        { note: deg(d), dur: 8 },
        { note: deg(d), dur: 8, vibrato: waves },
      ]);
      items[0] = { ...items[0]!, dynamic: "mf" };
      return phrase(items, signatureOf(ctx), {
        slurs: [
          [0, 1],
          [2, 3],
        ],
      });
    },
  },
  {
    id: "dinamicas",
    title: "Dinâmicas",
    summary: "Do pianíssimo ao fortíssimo, crescendo e diminuendo, todos no mesmo volume.",
    howTo:
      "Forte não é estourado e piano não é fraco: o som continua bonito e afinado. No crescendo e no diminuendo, dividam o caminho: ninguém chega antes ao forte. Escutem se algum colega sobra.",
    options: [
      {
        id: "dinamica",
        label: "Dinâmica",
        values: [
          { id: "pp", label: "pp" },
          { id: "p", label: "p" },
          { id: "mf", label: "mf" },
          { id: "f", label: "f" },
          { id: "ff", label: "ff" },
          { id: "cresc", label: "Crescendo" },
          { id: "dim", label: "Diminuendo" },
          { id: "cresc-dim", label: "Cresc. e dim." },
          { id: "degraus", label: "Em degraus" },
        ],
      },
    ],
    usesKey: true,
    build(ctx, choice, random) {
      const deg = scale(ctx);
      const sig = signatureOf(ctx);
      const pool = degreesIn(ctx, comfortOf(ctx.inst)).filter((d) => d >= -2 && d <= 9);
      // a nota longa: qualquer nota da escala na região confortável
      const t = deg(pick(pool, random));
      const d = choice.dinamica ?? "mf";
      if (d === "cresc" || d === "dim") {
        const [from, to]: [Dynamic, Dynamic] = d === "cresc" ? ["p", "f"] : ["f", "p"];
        return phrase(
          [
            { note: t, dur: 16, dynamic: from },
            { note: t, dur: 16 },
          ],
          sig,
          { slurs: [[0, 1]], hairpins: [{ from: 0, to: 1, end: to }] },
        );
      }
      if (d === "cresc-dim")
        return phrase(
          [
            { note: t, dur: 16, dynamic: "p" },
            { note: t, dur: 16, dynamic: "f" },
          ],
          sig,
          {
            slurs: [[0, 1]],
            hairpins: [
              { from: 0, to: 0, end: "f" },
              { from: 1, to: 1, end: "p" },
            ],
          },
        );
      if (d === "degraus")
        return phrase(
          (["p", "mf", "f", "ff"] as Dynamic[]).map((dynamic) => ({ note: t, dur: 8, dynamic })),
          sig,
        );
      const ds = walk(random, 4, pool, 2, [0, 2, 4]);
      const items = notes(ds.map(deg), 8);
      items[0] = { ...items[0]!, dynamic: d as Dynamic };
      return phrase(items, sig);
    },
  },
  {
    id: "arpejos",
    title: "Arpejos",
    summary: "As notas do acorde, uma de cada vez, em várias tonalidades.",
    howTo:
      "Troquem de tonalidade no seletor e toquem o mesmo arpejo. Cuidado com a terça: é ela que muda do maior para o menor.",
    options: [
      {
        id: "acorde",
        label: "Acorde",
        values: [
          { id: "maior", label: "Maior" },
          { id: "menor", label: "Menor" },
        ],
      },
      RHYTHM_OPTION([
        ["seminimas", "Semínimas"],
        ["colcheias", "Colcheias"],
      ]),
    ],
    usesKey: true,
    build(ctx, choice, random) {
      const deg = scale(ctx);
      const map = (d: number) =>
        choice.acorde === "menor" && ((d % 7) + 7) % 7 === 2 ? minorThird(deg(d)) : deg(d);
      const eighths = choice.ritmo === "colcheias";
      // desenhos de arpejo (subindo, descendo, em vai e volta, a partir da 5ª de baixo), os que cabem
      const pool = degreesIn(ctx, rangeOf(ctx.inst));
      const shapes = (eighths ? ARPEGGIOS_EIGHTHS : ARPEGGIOS_QUARTERS).filter((sh) =>
        sh.every((d) => pool.includes(d)),
      );
      const ds = pick(shapes, random);
      const items = closing(notes(ds.map(map), eighths ? 2 : 4), 8);
      items[0] = { ...items[0]!, dynamic: "mf" };
      return phrase(items, signatureOf(ctx));
    },
  },
  {
    id: "cromatica",
    title: "Passagem cromática",
    summary: "Um trecho curto de semitom em semitom, subindo, descendo ou os dois.",
    howTo:
      "Antes de tocar, confiram a digitação de cada nota devagar. Depois toquem no andamento, com os dedos (ou a vara) mudando todos juntos, bem no tempo.",
    options: [
      {
        id: "direcao",
        label: "Direção",
        values: [
          { id: "sobe", label: "Sobe" },
          { id: "desce", label: "Desce" },
          { id: "sobe-desce", label: "Sobe e desce" },
        ],
      },
      RHYTHM_OPTION([
        ["seminimas", "Semínimas"],
        ["colcheias", "Colcheias"],
      ]),
    ],
    usesKey: false,
    build(ctx, choice, random) {
      const [lo, hi] = comfortOf(ctx.inst);
      const eighths = choice.ritmo === "colcheias";
      const span = eighths ? 7 : 4;
      const dir = choice.direcao ?? "sobe";
      // começa numa nota natural, para a passagem toda caber na região confortável
      const starts: number[] = [];
      for (let m = lo; m + span <= hi; m++) if (chromaticSpell(m, true).acc === 0) starts.push(m);
      const low = pick(starts, random);
      const up = Array.from({ length: span + 1 }, (_, i) => chromaticSpell(low + i, true));
      const down = Array.from({ length: span + 1 }, (_, i) => chromaticSpell(low + span - i, false));
      const seq = dir === "desce" ? down : dir === "sobe-desce" ? [...up, ...down.slice(1)] : up;
      const items = closing(notes(seq, eighths ? 2 : 4), 8);
      items[0] = { ...items[0]!, dynamic: "mf" };
      return phrase(items, { acc: 0, steps: [] });
    },
  },
  {
    id: "grave-agudo",
    title: "Grave e agudo",
    summary: "Saltos entre a região grave e a aguda, sem perder o som.",
    howTo:
      "O ar sobe junto com a nota: mais rápido no agudo, mais largo no grave, sem apertar. Mantenham o mesmo volume nas duas notas.",
    options: [
      {
        id: "salto",
        label: "Salto",
        values: [
          { id: "oitava", label: "Oitava" },
          { id: "longe", label: "Mais longe" },
        ],
      },
      RHYTHM_OPTION([
        ["minimas", "Mínimas"],
        ["seminimas", "Semínimas"],
      ]),
    ],
    usesKey: true,
    build(ctx, choice, random) {
      const deg = scale(ctx);
      let low: WrittenNote;
      let high: WrittenNote;
      if (choice.salto === "longe") {
        const [lo, hi] = comfortOf(ctx.inst);
        const [rlo, rhi] = rangeOf(ctx.inst);
        // notas do acorde da tônica perto das pontas, um pouco além da região confortável
        const chord = degreesIn(ctx, [Math.max(rlo, lo - 3), Math.min(rhi, hi + 2)]).filter((d) =>
          isChordTone(d),
        );
        const lowD = pick(chord.slice(0, 2), random);
        low = deg(lowD);
        high = deg(
          pick(
            chord.slice(-2).filter((d) => d - lowD >= 9),
            random,
          ) ?? chord.at(-1)!,
        );
      } else {
        // uma oitava a partir de uma nota sorteada (as duas na região confortável)
        const pool = degreesIn(ctx, comfortOf(ctx.inst));
        const d = pick(
          pool.filter((x) => pool.includes(x + 7)),
          random,
        );
        low = deg(d);
        high = deg(d + 7);
      }
      // começa embaixo ou em cima
      if (random() < 0.5) [low, high] = [high, low];
      const quarters = choice.ritmo === "seminimas";
      const seq = quarters ? [low, high, low, high, low, high, low] : [low, high, low, high];
      const items = closing(notes(seq, quarters ? 4 : 8), 8);
      items[0] = { ...items[0]!, dynamic: "mf" };
      return phrase(items, signatureOf(ctx));
    },
  },
  {
    id: "graves",
    title: "Graves repetidos",
    summary: "As notas mais graves da escala, repetidas, com o som cheio.",
    howTo:
      "Garganta aberta e muito ar, sem empurrar a nota. Cada nota repetida tem que ter o mesmo começo: língua leve e o ar sempre ligado.",
    options: [
      RHYTHM_OPTION([
        ["minimas", "Mínimas"],
        ["seminimas", "Semínimas"],
        ["colcheias", "Colcheias"],
      ]),
      {
        id: "regiao",
        label: "Região",
        values: [
          { id: "confortavel", label: "Confortável" },
          { id: "extremo", label: "Mais grave" },
        ],
      },
    ],
    usesKey: true,
    build(ctx, choice, random) {
      const [lo] = comfortOf(ctx.inst);
      const [rlo] = rangeOf(ctx.inst);
      const floor = choice.regiao === "extremo" ? rlo : lo;
      // três das quatro notas mais graves, numa ordem sorteada
      return repeated(ctx, threeOf(scaleBetween(ctx, floor, floor + 12).slice(0, 4), random), choice.ritmo);
    },
  },
  {
    id: "agudos",
    title: "Agudos repetidos",
    summary: "As notas mais agudas da região, repetidas, sem apertar.",
    howTo:
      "Ar rápido e apoiado, lábios firmes no canto, sem pressionar o bocal. Se o som fechar, descansem e voltem: agudo se constrói aos poucos.",
    options: [
      RHYTHM_OPTION([
        ["minimas", "Mínimas"],
        ["seminimas", "Semínimas"],
        ["colcheias", "Colcheias"],
      ]),
      {
        id: "regiao",
        label: "Região",
        values: [
          { id: "confortavel", label: "Confortável" },
          { id: "extremo", label: "Mais agudo" },
        ],
      },
    ],
    usesKey: true,
    build(ctx, choice, random) {
      const [, hi] = comfortOf(ctx.inst);
      const [, rhi] = rangeOf(ctx.inst);
      const ceiling = choice.regiao === "extremo" ? Math.min(rhi, hi + 3) : hi;
      // três das quatro notas mais agudas, numa ordem sorteada
      return repeated(ctx, threeOf(scaleBetween(ctx, ceiling - 12, ceiling).slice(-4), random), choice.ritmo);
    },
  },
];

/** três notas diferentes de `pool`, embaralhadas */
function threeOf(pool: WrittenNote[], random: Random): WrittenNote[] {
  const rest = [...pool];
  const out: WrittenNote[] = [];
  while (out.length < 3 && rest.length) out.push(rest.splice(Math.floor(random() * rest.length), 1)[0]!);
  return out;
}

/** cada nota um compasso inteiro repetida e, no fim, a primeira longa */
function repeated(ctx: SectionalContext, ns: WrittenNote[], rhythm = "minimas"): Phrase {
  const unit = rhythm === "colcheias" ? 2 : rhythm === "seminimas" ? 4 : 8;
  const items: Item[] = [];
  for (const n of ns)
    items.push(
      ...notes(
        Array.from({ length: 16 / unit }, () => n),
        unit,
      ),
    );
  items.push({ note: ns[0]!, dur: 16 });
  items[0] = { ...items[0]!, dynamic: "mf" };
  return phrase(items, signatureOf(ctx));
}

/** a primeira opção de cada escolha */
export const defaultChoice = (s: SectionalStation): Record<string, string> =>
  Object.fromEntries(s.options.map((o) => [o.id, o.values[0]!.id]));

/** todas as notas escritas da frase (as principais, as apogiaturas, a segunda nota dos tremolos e a de cima dos trinados) */
export const writtenNotes = (p: Phrase): WrittenNote[] =>
  p.events.flatMap((e) => [e.grace, e.note, e.tremolo?.alt, e.trill].filter((n): n is WrittenNote => !!n));
