/**
 * "Primeira nota": a primeira nota escrita de uma parte, lida do MusicXML publicado (as partes já vêm
 * transpostas, na nota escrita de cada instrumento). Sem DOM: lê o texto do arquivo.
 */
import { noteFrom, type Accidental, type WrittenNote } from "../notes";

export interface FirstNote {
  /** número do compasso, como na partitura */
  measure: string;
  note: WrittenNote;
}

const LETTERS = "CDEFGAB";

/** a primeira nota com altura (pula pausas e appoggiaturas); null se a parte só tem pausas */
export function firstNote(xml: string): FirstNote | null {
  const measures = xml.matchAll(/<measure\b([^>]*)>([\s\S]*?)<\/measure>/g);
  for (const [, attrs, body] of measures) {
    for (const [note] of body!.matchAll(/<note\b[^>]*>[\s\S]*?<\/note>/g)) {
      if (/<rest\b|<grace\b/.test(note)) continue;
      const step = /<step>\s*([A-G])\s*<\/step>/.exec(note)?.[1];
      const octave = /<octave>\s*(-?\d+)\s*<\/octave>/.exec(note)?.[1];
      if (!step || !octave) continue;
      const alter = Math.round(Number(/<alter>\s*(-?[\d.]+)\s*<\/alter>/.exec(note)?.[1] ?? 0));
      if (alter < -1 || alter > 1) continue; // dobrado: raríssimo numa 1ª nota
      return {
        measure: /\bnumber="([^"]*)"/.exec(attrs!)?.[1] ?? "?",
        note: noteFrom(LETTERS.indexOf(step), alter as Accidental, Number(octave)),
      };
    }
  }
  return null;
}
