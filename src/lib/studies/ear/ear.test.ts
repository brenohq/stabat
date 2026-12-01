import { describe, expect, it } from "vitest";
import { studyInstrumentById, STUDY_INSTRUMENTS } from "../../fingering/instruments";
import { parseNote } from "../notes";
import {
  ECHO_LEVELS,
  INTERVALS,
  echoMelody,
  findNoteDegree,
  intervalQuestion,
  randomRoot,
  rhythmExercise,
  spellFrom,
  triad,
  upDownPair,
} from "./exercises";
import { firstNote } from "./repertoire";
import {
  CONCERT_KEYS,
  GROUPS,
  comfortableShift,
  concertTonic,
  degreeNote,
  groupOf,
  transposeNote,
  writtenFor,
  writtenForInstrument,
  writtenSignature,
} from "./transposition";

/** sorteio previsível (LCG) */
function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2 ** 31;
    return s / 2 ** 31;
  };
}

const group = (id: string) => GROUPS.find((g) => g.id === id)!;
const names = (ids: string[]) => ids.map((id) => parseNote(id).name);

describe("grupos de transposição", () => {
  it("todo instrumento está em exatamente um grupo", () => {
    expect(GROUPS.flatMap((g) => g.instruments)).toHaveLength(STUDY_INSTRUMENTS.length);
    expect(group("sib").instruments.map((i) => i.id)).toEqual([
      "clarinete",
      "sax-tenor",
      "trompete",
      "trombone",
      "bombardino",
      "sousafone",
    ]);
    expect(group("mib").instruments.map((i) => i.id)).toEqual(["sax-alto", "saxhorn", "tuba"]);
    expect(group("do").instruments.map((i) => i.id)).toEqual(["flauta-doce"]);
  });

  it("Si♭ de concerto: Dó para os Sib, Sol para os Mib, Si♭ para a flauta", () => {
    const bb = concertTonic("Bb");
    expect(bb.id).toBe("Bb3");
    expect(transposeNote(bb, group("sib")).name).toBe("Dó");
    expect(transposeNote(bb, group("mib")).name).toBe("Sol");
    expect(transposeNote(bb, group("do")).name).toBe("Si♭");
  });

  it("a nota escrita soa a nota de concerto em todo instrumento (sem contar a oitava)", () => {
    for (const inst of STUDY_INSTRUMENTS)
      for (const key of CONCERT_KEYS) {
        const concert = concertTonic(key);
        const [written] = writtenForInstrument([concert], inst);
        expect((((written!.midi + inst.transpose - concert.midi) % 12) + 12) % 12).toBe(0);
      }
  });

  it("toda tonalidade de concerto tem armadura escrita em todos os grupos", () => {
    for (const key of CONCERT_KEYS)
      for (const g of GROUPS) expect(() => writtenSignature(key, g)).not.toThrow();
    expect(writtenSignature("Bb", group("sib")).steps).toHaveLength(0);
    expect(writtenSignature("Bb", group("mib"))).toMatchObject({ acc: 1, steps: [8] });
    expect(writtenSignature("Eb", group("sib"))).toMatchObject({ acc: -1, steps: [4] });
  });

  it("a melodia escrita fica no meio da pauta e mantém o desenho", () => {
    const tonic = concertTonic("Bb");
    const melody = [0, 2, 4, 7].map((d) => degreeNote(tonic, "major", d));
    expect(melody.map((n) => n.id)).toEqual(["Bb3", "D4", "F4", "Bb4"]);
    const sib = writtenFor(melody, group("sib"));
    expect(sib.map((n) => n.id)).toEqual(["C4", "E4", "G4", "C5"]);
    expect(writtenFor(melody, group("mib")).map((n) => n.id)).toEqual(["G4", "B4", "D5", "G5"]);
    expect(comfortableShift([48, 52, 55])).toBe(1);
  });

  it("a tuba lê o Si♭ de concerto como Sol, dentro da sua extensão", () => {
    const [n] = writtenForInstrument([concertTonic("Bb")], studyInstrumentById("tuba")!);
    expect(n!.name).toBe("Sol");
    expect(groupOf(studyInstrumentById("tuba")!).id).toBe("mib");
  });
});

describe("sorteios", () => {
  it("sobe ou desce: a resposta confere com as notas", () => {
    const r = seeded(7);
    for (let i = 0; i < 200; i++) {
      const p = upDownPair(((i % 3) + 1) as 1 | 2 | 3, r);
      const d = p.second - p.first;
      expect(p.answer).toBe(d > 0 ? "up" : d < 0 ? "down" : "same");
    }
  });

  it("eco: graus dentro do nível, sem nota repetida e saltos no limite", () => {
    const r = seeded(3);
    for (const level of [1, 2, 3] as const) {
      const { low, high, leap } = ECHO_LEVELS[level];
      for (let i = 0; i < 100; i++) {
        const m = echoMelody(5, level, r);
        expect(m).toHaveLength(5);
        if (level < 3) expect(m[0]).toBe(0);
        m.forEach((d, j) => {
          expect(d).toBeGreaterThanOrEqual(low);
          expect(d).toBeLessThanOrEqual(high);
          if (j) {
            expect(d).not.toBe(m[j - 1]);
            expect(Math.abs(d - m[j - 1]!)).toBeLessThanOrEqual(leap);
          }
        });
      }
    }
  });

  it("achar a nota não repete a anterior", () => {
    const r = seeded(5);
    let prev: number | undefined;
    for (let i = 0; i < 100; i++) {
      const d = findNoteDegree(7, r, prev);
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThanOrEqual(7);
      expect(d).not.toBe(prev);
      prev = d;
    }
  });

  it("intervalos: soletrados certo e legíveis em todos os grupos", () => {
    const r = seeded(11);
    expect(spellFrom(parseNote("Bb3"), 2, 4)!.id).toBe("D4");
    expect(spellFrom(parseNote("D4"), 2, 4)!.id).toBe("F#4");
    for (const iv of INTERVALS)
      for (const dir of ["up", "down", "together"] as const)
        for (let i = 0; i < 20; i++) {
          const q = intervalQuestion([iv.id], dir, r);
          const [a, b] = q.notes;
          expect(Math.abs(b.midi - a.midi)).toBe(iv.semis);
          if (dir === "down") expect(a.midi).toBeGreaterThan(b.midi);
          for (const n of q.notes) for (const g of GROUPS) expect(() => transposeNote(n, g)).not.toThrow();
        }
  });

  it("tríades maiores e menores", () => {
    expect(names(triad(parseNote("Bb3"), "major").map((n) => n.id))).toEqual(["Si♭", "Ré", "Fá"]);
    expect(names(triad(parseNote("Bb3"), "minor").map((n) => n.id))).toEqual(["Si♭", "Ré♭", "Fá"]);
    const r = seeded(2);
    for (let i = 0; i < 50; i++) {
      const root = randomRoot(r);
      for (const q of ["major", "minor"] as const)
        for (const n of triad(root, q))
          for (const g of GROUPS) expect(() => transposeNote(n, g)).not.toThrow();
    }
  });

  it("ritmo: dois compassos com as células até o nível", () => {
    const r = seeded(9);
    for (let i = 0; i < 30; i++) {
      const ex = rhythmExercise(1, r);
      expect(ex.events.reduce((a, e) => a + e.dur, 0)).toBe(32);
      expect(ex.events.every((e) => !e.rest)).toBe(true);
    }
  });
});

describe("primeira nota do MusicXML", () => {
  it("pula pausas e appoggiaturas e lê o acidente", () => {
    const xml = `<part id="P1">
      <measure number="1"><note><rest/><duration>4</duration></note></measure>
      <measure number="2"><note><grace/><pitch><step>D</step><octave>5</octave></pitch></note>
        <note default-x="12"><pitch><step>B</step><alter>-1</alter><octave>4</octave></pitch></note></measure>
    </part>`;
    expect(firstNote(xml)).toEqual({ measure: "2", note: parseNote("Bb4") });
  });

  it("só pausas: null", () => {
    expect(firstNote(`<measure number="1"><note><rest/></note></measure>`)).toBeNull();
  });
});
