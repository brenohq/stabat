/**
 * Sorteios das atividades da Percepção em grupo. Tudo em som de concerto (o que a caixa toca); a
 * escrita de cada grupo sai de `transposition.ts`. Puro: o sorteio (random) vem de fora.
 */
import { CELLS, type RhythmLevel } from "../../games/rhythm/cells";
import { generateExercise, type Exercise } from "../../games/rhythm/measure";
import { noteFrom, type Accidental, type WrittenNote } from "../notes";
import { GROUPS, transposeNote } from "./transposition";

type Random = () => number;

const pick = <T>(xs: readonly T[], random: Random): T => xs[Math.floor(random() * xs.length)]!;
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// ---------- sobe ou desce ----------
export type Direction = "up" | "down" | "same";
export type UpDownLevel = 1 | 2 | 3;

export const UP_DOWN_LEVELS: Record<UpDownLevel, { name: string; detail: string; semis: number[] }> = {
  1: { name: "Saltos grandes", detail: "de uma quarta a uma oitava", semis: range(5, 12) },
  2: { name: "Saltos pequenos", detail: "de um tom a uma terça", semis: [2, 3, 4] },
  3: { name: "Bem perto", detail: "meio tom ou um tom", semis: [1, 2] },
};

export interface UpDownPair {
  /** MIDI de concerto */
  first: number;
  second: number;
  answer: Direction;
}

/** duas notas; uma vez em cinco a mesma nota repetida */
export function upDownPair(level: UpDownLevel, random: Random): UpDownPair {
  const first = pick(range(58, 72), random);
  if (random() < 0.2) return { first, second: first, answer: "same" };
  const up = random() < 0.5;
  const semis = pick(UP_DOWN_LEVELS[level].semis, random);
  return { first, second: first + (up ? semis : -semis), answer: up ? "up" : "down" };
}

// ---------- eco e achar a nota ----------
export type EchoLevel = 1 | 2 | 3;

/** graus da escala (0 = tônica), por onde a melodia anda e o maior salto */
export const ECHO_LEVELS: Record<
  EchoLevel,
  { name: string; detail: string; low: number; high: number; leap: number }
> = {
  1: { name: "Três notas", detail: "tônica, 2ª e 3ª, de grau em grau", low: 0, high: 2, leap: 1 },
  2: { name: "Cinco notas", detail: "da tônica à 5ª, graus e terças", low: 0, high: 4, leap: 2 },
  3: { name: "A escala toda", detail: "da 5ª de baixo à oitava, saltos até a 5ª", low: -3, high: 7, leap: 4 },
};

/** de onde a frase pode começar: notas do acorde da tônica dentro do nível */
const ECHO_STARTS: Record<EchoLevel, number[]> = { 1: [0, 2], 2: [0, 2, 4], 3: [0, 2, 4] };

function echoDraw(count: number, level: EchoLevel, random: Random): number[] {
  const { low, high, leap } = ECHO_LEVELS[level];
  const out = [pick(ECHO_STARTS[level], random)];
  while (out.length < count) {
    const prev = out.at(-1)!;
    const next = range(low, high).filter((d) => d !== prev && Math.abs(d - prev) <= leap);
    out.push(pick(next, random));
  }
  return out;
}

/**
 * Uma melodia de `count` graus da escala maior, começando numa nota do acorde da tônica; nunca
 * repete a nota de antes (o eco tem que ter desenho) nem a frase anterior (`prev`).
 */
export function echoMelody(count: number, level: EchoLevel, random: Random, prev?: number[]): number[] {
  const same = (m: number[]) => !!prev && m.length === prev.length && m.every((d, i) => d === prev[i]);
  let m = echoDraw(count, level, random);
  for (let i = 0; i < 50 && same(m); i++) m = echoDraw(count, level, random);
  return m;
}

/** uma nota da escala, da tônica até o grau `high`, para "achar a nota" (diferente da última) */
export function findNoteDegree(high: number, random: Random, prev?: number): number {
  return pick(
    range(0, high).filter((d) => d !== prev),
    random,
  );
}

// ---------- intervalos ----------
export interface Interval {
  id: string;
  semis: number;
  /** quantas letras sobe (terça = 2) */
  letters: number;
  name: string;
  /** "3ª M" */
  short: string;
  /** música que começa com o intervalo subindo, para lembrar */
  song: string;
}

export const INTERVALS: Interval[] = [
  {
    id: "2m",
    semis: 1,
    letters: 1,
    name: "Segunda menor",
    short: "2ª m",
    song: "Tubarão (tema do filme): “mi–fá, mi–fá”",
  },
  {
    id: "2M",
    semis: 2,
    letters: 1,
    name: "Segunda maior",
    short: "2ª M",
    song: "Parabéns a Você: do “ra” para o “béns”",
  },
  {
    id: "3m",
    semis: 3,
    letters: 2,
    name: "Terça menor",
    short: "3ª m",
    song: "Greensleeves: as duas primeiras notas",
  },
  {
    id: "3M",
    semis: 4,
    letters: 2,
    name: "Terça maior",
    short: "3ª M",
    song: "When the Saints Go Marching In: “Oh, when”",
  },
  {
    id: "4J",
    semis: 5,
    letters: 3,
    name: "Quarta justa",
    short: "4ª J",
    song: "Marcha Nupcial (Wagner): “lá vem a noiva”",
  },
  {
    id: "5J",
    semis: 7,
    letters: 4,
    name: "Quinta justa",
    short: "5ª J",
    song: "Brilha, Brilha, Estrelinha: “bri-lha, bri-lha”",
  },
  { id: "6M", semis: 9, letters: 5, name: "Sexta maior", short: "6ª M", song: "My Bonnie: “My Bon-nie”" },
  { id: "8J", semis: 12, letters: 7, name: "Oitava", short: "8ª", song: "Além do Arco-Íris: “Some-where”" },
];
export const DEFAULT_INTERVALS = ["2M", "3M", "4J", "5J", "8J"];

export const intervalById = (id: string) => INTERVALS.find((i) => i.id === id);

/** a nota que fica `letters` letras e `semis` semitons acima (ou abaixo, com valores negativos) */
export function spellFrom(from: WrittenNote, letters: number, semis: number): WrittenNote | null {
  const raw = from.letter + letters;
  const natural = noteFrom(((raw % 7) + 7) % 7, 0, from.octave + Math.floor(raw / 7));
  const acc = from.midi + semis - natural.midi;
  return acc < -1 || acc > 1 ? null : noteFrom(natural.letter, acc as Accidental, natural.octave);
}

// fundamentais de concerto sem sustenido, para todos os grupos lerem fácil
const ROOTS: [letter: number, acc: Accidental][] = [
  [6, -1],
  [0, 0],
  [1, 0],
  [2, -1],
  [3, 0],
  [4, 0],
  [5, -1],
];

export type IntervalDirection = "up" | "down" | "together";

export interface IntervalQuestion {
  interval: Interval;
  /** as duas notas de concerto, na ordem em que tocam */
  notes: [WrittenNote, WrittenNote];
}

/** Dó♭, Fá♭, Mi♯, Si♯: certas, mas estranhas para quem está começando */
const odd = (n: WrittenNote) =>
  (n.acc < 0 && (n.letter === 0 || n.letter === 3)) || (n.acc > 0 && (n.letter === 2 || n.letter === 6));

/** nenhuma grafia estranha no som nem na escrita de nenhum grupo */
const readable = (notes: WrittenNote[]) =>
  notes.every((n) => !odd(n) && GROUPS.every((g) => !odd(transposeNote(n, g))));

/** sorteia um intervalo dos escolhidos a partir de uma fundamental que soletra bem */
export function intervalQuestion(
  ids: string[],
  direction: IntervalDirection,
  random: Random,
): IntervalQuestion {
  const pool = INTERVALS.filter((i) => ids.includes(i.id));
  const interval = pick(pool.length ? pool : INTERVALS, random);
  for (;;) {
    const [letter, acc] = pick(ROOTS, random);
    // descendo, a 1ª nota fica mais aguda; a de baixo sempre entre Lá♭3 e Ré4
    const low = noteFrom(letter, acc, letter >= 5 ? 3 : 4);
    const high = spellFrom(low, interval.letters, interval.semis);
    if (!high || !readable([low, high])) continue;
    return { interval, notes: direction === "down" ? [high, low] : [low, high] };
  }
}

// ---------- acordes ----------
export type Quality = "major" | "minor";
export const TRIAD_DEGREES = [0, 2, 4];
export const PENTATONIC_DEGREES = [0, 1, 2, 4, 5, 7];

export const randomQuality = (random: Random): Quality => (random() < 0.5 ? "major" : "minor");

/** a tríade maior ou menor de uma fundamental de concerto, soletrada */
export function triad(root: WrittenNote, quality: Quality): WrittenNote[] {
  return [root, spellFrom(root, 2, quality === "major" ? 4 : 3)!, spellFrom(root, 4, 7)!];
}

/** uma fundamental para o "maior ou menor?" (sem sustenidos, para o menor não pedir dobrado) */
export function randomRoot(random: Random): WrittenNote {
  const [letter, acc] = pick(
    ROOTS.filter(([l, a]) => !(a < 0 && (l === 2 || l === 5))),
    random,
  );
  return noteFrom(letter, acc, letter >= 5 ? 3 : 4);
}

// ---------- ritmo ----------
/** dois compassos com as células até o nível (as do nível com peso dobrado) */
export function rhythmExercise(level: RhythmLevel, random: Random, prevKey?: string): Exercise {
  const cands = CELLS.filter((c) => c.level <= level).map((cell) => ({
    cell,
    weight: cell.level === level ? 2 : 1,
  }));
  return generateExercise(cands, { random, prevKey });
}
