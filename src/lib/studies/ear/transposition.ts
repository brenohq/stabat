/**
 * Percepção em grupo: um som de concerto e o nome que ele tem em cada instrumento.
 *
 * Os instrumentos da banda se dividem em três grupos de transposição: em Si♭ (escrevem um tom acima
 * do som), em Mi♭ (escrevem uma sexta maior acima) e em Dó (a flauta doce: escreve o som, uma oitava
 * abaixo). Tudo aqui é soletrado pela letra: Si♭ de concerto vira Dó (não Si♯) para os instrumentos em
 * Si♭ e Sol para os em Mi♭.
 */
import { STUDY_INSTRUMENTS, type StudyInstrument } from "../../fingering/instruments";
import { noteFrom, parseNote, type Accidental, type WrittenNote } from "../notes";
import { keySignature, scaleNotes, type KeySignature, type Mode } from "../scales";

export type GroupId = "sib" | "mib" | "do";

export interface TranspositionGroup {
  id: GroupId;
  /** "Instrumentos em Si♭" */
  label: string;
  /** semitons do som até a nota escrita (sem contar oitavas) */
  semis: number;
  /** letras do som até a nota escrita (Si♭ → Dó = 1) */
  letters: number;
  instruments: StudyInstrument[];
}

const pc = (n: number) => ((n % 12) + 12) % 12;

const GROUP_DEFS: Omit<TranspositionGroup, "instruments">[] = [
  { id: "sib", label: "Instrumentos em Si♭", semis: 2, letters: 1 },
  { id: "mib", label: "Instrumentos em Mi♭", semis: 9, letters: 5 },
  { id: "do", label: "Instrumentos em Dó", semis: 0, letters: 0 },
];

/** os três grupos, cada um com os seus instrumentos (pela transposição de cada instrumento) */
export const GROUPS: TranspositionGroup[] = GROUP_DEFS.map((g) => ({
  ...g,
  instruments: STUDY_INSTRUMENTS.filter((i) => pc(-i.transpose) === g.semis),
}));

export const groupOf = (inst: StudyInstrument): TranspositionGroup =>
  GROUPS.find((g) => g.instruments.includes(inst))!;

/** a nota escrita, para o grupo, de um som de concerto (soletrado), na mesma oitava de partida */
export function transposeNote(concert: WrittenNote, group: Pick<TranspositionGroup, "semis" | "letters">) {
  const letter = concert.letter + group.letters;
  const target = concert.midi + group.semis;
  const natural = noteFrom(letter % 7, 0, concert.octave + Math.floor(letter / 7));
  const acc = target - natural.midi;
  if (acc < -1 || acc > 1) throw new Error(`acidente duplo ao transpor ${concert.id}`);
  return noteFrom(natural.letter, acc as Accidental, natural.octave);
}

/** muda a nota de oitava (mesma grafia) */
export const shiftOctave = (n: WrittenNote, octaves: number) =>
  octaves ? noteFrom(n.letter, n.acc, n.octave + octaves) : n;

/**
 * A oitava que deixa as notas no meio da pauta: tudo entre `low` e `high` (MIDI) quando dá, com a
 * média mais perto de `center`. Devolve quantas oitavas mudar.
 */
export function comfortableShift(midis: number[], { low = 57, high = 81, center = 69 } = {}): number {
  const mean = midis.reduce((a, m) => a + m, 0) / midis.length;
  let best = 0;
  let bestScore = Infinity;
  for (let k = -4; k <= 4; k++) {
    const lo = Math.min(...midis) + 12 * k;
    const hi = Math.max(...midis) + 12 * k;
    const out = Math.max(0, low - lo) + Math.max(0, hi - high);
    const score = out * 100 + Math.abs(mean + 12 * k - center);
    if (score < bestScore) {
      bestScore = score;
      best = k;
    }
  }
  return best;
}

/** as tonalidades de concerto oferecidas (as mais fáceis para os grupos em Si♭ e Mi♭ primeiro) */
export const CONCERT_KEYS = ["Bb", "Eb", "F", "Ab", "C"] as const;
export type ConcertKey = (typeof CONCERT_KEYS)[number];
export const DEFAULT_KEY: ConcertKey = "Bb";

/** a tônica de concerto, numa oitava média (Si♭3, Mi♭4, Fá3 …) para o piano */
export function concertTonic(key: ConcertKey): WrittenNote {
  const n = parseNote(`${key}4`);
  return n.midi > 65 ? shiftOctave(n, -1) : n;
}

export const keyName = (key: ConcertKey) => parseNote(`${key}4`).name;

/** grau da escala (0 = tônica, 7 = oitava, negativo = abaixo) a partir da tônica, soletrado */
export function degreeNote(tonic: WrittenNote, mode: Mode, degree: number): WrittenNote {
  const octave = Math.floor(degree / 7);
  const base = scaleNotes(tonic.id, mode)[((degree % 7) + 7) % 7]!;
  return shiftOctave(base, octave);
}

/** a armadura da tonalidade escrita para o grupo (só tonalidades maiores) */
export function writtenSignature(key: ConcertKey, group: TranspositionGroup): KeySignature {
  const written = transposeNote(concertTonic(key), group);
  return keySignature(written.id.replace(/\d+$/, ""), "major");
}

/**
 * Uma sequência de sons de concerto escrita para o grupo: transposta e posta na oitava que fica no
 * meio da pauta (a mesma mudança para todas as notas, para o desenho da melodia não mudar).
 */
export function writtenFor(concert: WrittenNote[], group: TranspositionGroup, range?: [number, number]) {
  const notes = concert.map((n) => transposeNote(n, group));
  const shift = comfortableShift(
    notes.map((n) => n.midi),
    range ? { low: range[0], high: range[1], center: (range[0] + range[1]) / 2 } : undefined,
  );
  return notes.map((n) => shiftOctave(n, shift));
}

/** a mesma coisa para um instrumento só, dentro da extensão confortável dele */
export function writtenForInstrument(concert: WrittenNote[], inst: StudyInstrument) {
  const low = parseNote(inst.range[0]).midi;
  const high = parseNote(inst.range[1]).midi;
  // o meio da extensão, sem as notas mais agudas (um iniciante vive na parte de baixo)
  return writtenFor(concert, groupOf(inst), [Math.max(low, 57), Math.min(high, 79)]);
}
