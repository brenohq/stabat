/**
 * Ensaio de naipes: músicos do mesmo instrumento tocando juntos. Cada atividade monta uma frase curta
 * escrita para o naipe (na tonalidade escolhida, dentro da extensão confortável do instrumento), que a
 * caixa toca como exemplo antes de o naipe tocar. Puro: o sorteio (random) vem de fora.
 */
import { rangeOf, type StudyInstrument } from "../../fingering/instruments";
import type { RhythmLevel } from "../../games/rhythm/cells";
import { LEVEL_NAMES } from "../../games/rhythm/cells";
import { noteFrom, type WrittenNote } from "../notes";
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
  /** sorteia: tem o botão "Outro" */
  random: boolean;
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
          { id: "tonica", label: "Tônica" },
          { id: "quinta", label: "Tônica e 5ª" },
          { id: "acorde", label: "Acorde" },
        ],
      },
    ],
    usesKey: true,
    random: false,
    build(ctx, choice) {
      const deg = scale(ctx);
      const ds = choice.notas === "acorde" ? [0, 2, 4, 7] : choice.notas === "quinta" ? [0, 4] : [0, 0];
      const items = notes(ds.map(deg), 16);
      items[0] = { ...items[0]!, dynamic: "mf" };
      return phrase(items, signatureOf(ctx));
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
    random: true,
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
    random: false,
    build(ctx, choice) {
      const deg = scale(ctx);
      const art = ARTICULATIONS[choice.articulacao ?? "legato"] ?? "legato";
      const eighths = choice.ritmo === "colcheias";
      const ds = eighths ? [0, 1, 2, 3, 4, 3, 2, 1, 0, 2, 4, 2, 0] : [0, 1, 2, 3, 4, 2, 0];
      const unit = eighths ? 2 : 4;
      const lastDur = eighths ? 8 : 8;
      let items = closing(notes(ds.map(deg), unit), lastDur);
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
    random: false,
    build(ctx, choice) {
      const deg = scale(ctx);
      const a = deg(0);
      const b = deg(Number(choice.intervalo ?? 5) - 1);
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
    random: false,
    build(ctx, choice) {
      const deg = scale(ctx);
      // de baixo, a frase começa na 3ª (a nota abaixo da tônica pode não existir no instrumento)
      const ds = choice.tipo === "cima" || !choice.tipo ? [0, 2, 4, 2, 0] : [2, 4, 7, 4, 2];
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
    random: false,
    build(ctx, choice) {
      const deg = scale(ctx);
      const sig = signatureOf(ctx);
      const t = deg(0);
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
      const items = notes([0, 2, 4, 2].map(deg), 8);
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
    random: false,
    build(ctx, choice) {
      const deg = scale(ctx);
      const third = choice.acorde === "menor" ? spellFrom(deg(0), 2, 3)! : deg(2);
      const map = (d: number) => (d === 2 ? third : deg(d));
      const eighths = choice.ritmo === "colcheias";
      const ds = eighths ? [0, 2, 4, 7, 4, 2, 0, 2, 4, 7, 4, 2, 0] : [0, 2, 4, 7, 4, 2, 0];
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
    random: true,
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
    random: false,
    build(ctx, choice) {
      const deg = scale(ctx);
      let low = deg(0);
      let high = deg(7);
      if (choice.salto === "longe") {
        const [lo, hi] = comfortOf(ctx.inst);
        const [rlo, rhi] = rangeOf(ctx.inst);
        // as notas do acorde da tônica mais longe, um pouco além da região confortável
        const chord = scaleBetween(ctx, Math.max(rlo, lo - 3), Math.min(rhi, hi + 2)).filter((n) =>
          [0, 2, 4].includes((((n.letter - writtenTonic(ctx.inst, ctx.key).letter) % 7) + 7) % 7),
        );
        low = chord[0] ?? low;
        high = chord.at(-1) ?? high;
      }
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
    random: false,
    build(ctx, choice) {
      const [lo] = comfortOf(ctx.inst);
      const [rlo] = rangeOf(ctx.inst);
      const floor = choice.regiao === "extremo" ? rlo : lo;
      const three = scaleBetween(ctx, floor, floor + 12)
        .slice(0, 3)
        .reverse();
      return repeated(ctx, three, choice.ritmo);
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
    random: false,
    build(ctx, choice) {
      const [, hi] = comfortOf(ctx.inst);
      const [, rhi] = rangeOf(ctx.inst);
      const ceiling = choice.regiao === "extremo" ? Math.min(rhi, hi + 3) : hi;
      const three = scaleBetween(ctx, ceiling - 12, ceiling).slice(-3);
      return repeated(ctx, three, choice.ritmo);
    },
  },
];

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

/** todas as notas escritas da frase (as principais e as apogiaturas) */
export const writtenNotes = (p: Phrase): WrittenNote[] =>
  p.events.flatMap((e) => [e.grace, e.note].filter((n): n is WrittenNote => !!n));
