/**
 * As notas do "Que nota é essa?", 22 por clave, na ordem em que o jogo as apresenta.
 * Passo: 0 = 1ª linha da pauta (Mi4 na clave de sol, Sol2 na de fá); cada passo é meia linha
 * (linha → espaço → linha).
 */

export const NAMES = ["Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"] as const;
export const LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;
/** uma cor por nome de nota (como num xilofone infantil); a mesma no botão e na nota acertada */
export const NOTE_COLORS = ["#d64541", "#e8822a", "#d4a514", "#3f9d4f", "#22a09c", "#3b74cc", "#8a52c4"];

export type Level = 1 | 2 | 3;

export type Clef = "treble" | "bass";

export interface ClefInfo {
  id: Clef;
  name: string;
  /** onde fica a nota que dá nome à clave */
  detail: string;
}

export const CLEFS: ClefInfo[] = [
  { id: "treble", name: "Clave de Sol", detail: "Sol na 2ª linha" },
  { id: "bass", name: "Clave de Fá", detail: "Fá na 4ª linha" },
];
export const DEFAULT_CLEF: Clef = "treble";
export const isClef = (x: unknown): x is Clef => x === "treble" || x === "bass";
export const clefInfo = (c: Clef): ClefInfo => CLEFS.find((x) => x.id === c)!;

export interface GameNote {
  /** notação científica (C4 = dó central) */
  id: string;
  step: number;
  level: Level;
  /** índice em NAMES/LETTERS: a resposta certa */
  idx: number;
  name: string;
  /** frequência da altura escrita, em Hz */
  freq: number;
  /** o que o jogo toca, em Hz: a altura escrita; na clave de fá, uma oitava acima (as graves quase
   *  não saem no alto-falante do celular). A pauta não muda. */
  sound: number;
  /** onde a nota fica, para a dica: "na 2ª linha" */
  place: string;
}

export const LEVEL_NAMES: Record<Level, string> = {
  1: "Dentro da pauta",
  2: "Saindo da pauta",
  3: "Linhas suplementares",
};

type Order = [id: string, step: number, level: Level][];

const TREBLE: Order = [
  // nível 1: dentro da pauta e o dó central
  ["G4", 2, 1],
  ["F4", 1, 1],
  ["A4", 3, 1],
  ["B4", 4, 1],
  ["D4", -1, 1],
  ["E4", 0, 1],
  ["C4", -2, 1],
  // nível 2: o alto da pauta e as primeiras suplementares de baixo
  ["C5", 5, 2],
  ["D5", 6, 2],
  ["E5", 7, 2],
  ["F5", 8, 2],
  ["G5", 9, 2],
  ["B3", -3, 2],
  ["A3", -4, 2],
  // nível 3: até 3 suplementares embaixo e 4 em cima
  ["G3", -5, 3],
  ["F3", -6, 3],
  ["A5", 10, 3],
  ["B5", 11, 3],
  ["C6", 12, 3],
  ["D6", 13, 3],
  ["E6", 14, 3],
  ["F6", 15, 3],
];

/** clave de fá, espelhando a de sol: começa no Fá da clave e sobe até o dó central (suplementar de
 *  cima); depois o resto da pauta e as primeiras suplementares; por fim 3 embaixo e 3 em cima */
const BASS: Order = [
  // nível 1: em volta da linha do Fá e o dó central
  ["F3", 6, 1],
  ["G3", 7, 1],
  ["E3", 5, 1],
  ["D3", 4, 1],
  ["A3", 8, 1],
  ["B3", 9, 1],
  ["C4", 10, 1],
  // nível 2: o baixo da pauta e as primeiras suplementares de cima
  ["C3", 3, 2],
  ["B2", 2, 2],
  ["A2", 1, 2],
  ["G2", 0, 2],
  ["F2", -1, 2],
  ["D4", 11, 2],
  ["E4", 12, 2],
  // nível 3: até 3 suplementares embaixo e 3 em cima
  ["E2", -2, 3],
  ["D2", -3, 3],
  ["F4", 13, 3],
  ["G4", 14, 3],
  ["C2", -4, 3],
  ["B1", -5, 3],
  ["A1", -6, 3],
  ["A4", 15, 3],
];

const ORDINAL = ["1ª", "2ª", "3ª", "4ª", "5ª"];
const SEMITONE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function placeOf(step: number): string {
  if (step >= 0 && step <= 8) {
    if (step % 2 === 0) return `na ${ORDINAL[step / 2]} linha`;
    return `no ${ORDINAL[(step - 1) / 2]!.replace("ª", "º")} espaço`;
  }
  if (step === -1) return "logo abaixo da pauta";
  if (step === 9) return "logo acima da pauta";
  const below = step < 0;
  const n = below ? Math.floor(-step / 2) : Math.floor((step - 8) / 2);
  const where = below ? "de baixo" : "de cima";
  if (step % 2 === 0) return `na ${n}ª linha suplementar ${where}`;
  return `${below ? "abaixo" : "acima"} da ${n}ª linha suplementar`;
}

const build = (order: Order, soundOctave = 0): GameNote[] =>
  order.map(([id, step, level]) => {
    const letter = id.charAt(0);
    const idx = LETTERS.indexOf(letter as (typeof LETTERS)[number]);
    const midi = 12 * (Number(id.slice(1)) + 1) + SEMITONE[letter]!;
    return {
      id,
      step,
      level,
      idx,
      name: NAMES[idx]!,
      freq: 440 * 2 ** ((midi - 69) / 12),
      sound: 440 * 2 ** ((midi + 12 * soundOctave - 69) / 12),
      place: placeOf(step),
    };
  });

/** as notas da clave de sol (a clave padrão) */
export const NOTES: GameNote[] = build(TREBLE);
const BY_CLEF: Record<Clef, GameNote[]> = { treble: NOTES, bass: build(BASS, 1) };
export const notesFor = (clef: Clef): GameNote[] => BY_CLEF[clef];

export function noteById(id: string, clef: Clef = DEFAULT_CLEF): GameNote {
  const n = BY_CLEF[clef].find((x) => x.id === id);
  if (!n) throw new Error(`nota desconhecida: ${id}`);
  return n;
}
