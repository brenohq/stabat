import { describe, expect, it } from "vitest";
import { rangeOf, studyInstrumentById, STUDY_INSTRUMENTS } from "../../fingering/instruments";
import { fingeringFor } from "../../fingering/tables";
import { parseNote } from "../notes";
import { CONCERT_KEYS } from "../ear/transposition";
import { DYNAMIC_GAIN, MEASURE, displayAccidentals, perform, phrase, restsFrom, type Phrase } from "./phrase";
import {
  HARMONIC_SERIES,
  STATIONS,
  chromaticSpell,
  defaultChoice,
  writtenKeyName,
  writtenNotes,
  writtenTonic,
  type SectionalStation,
} from "./stations";

/** todas as combinações de opções da atividade */
function choices(s: SectionalStation): Record<string, string>[] {
  let out: Record<string, string>[] = [{}];
  for (const o of s.options) out = out.flatMap((c) => o.values.map((v) => ({ ...c, [o.id]: v.id })));
  return out;
}

const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

const sum = (p: Phrase) => p.events.reduce((a, e) => a + e.dur, 0);

describe("ensaio de naipes", () => {
  it("toda frase, de toda atividade, cabe na extensão de todo instrumento e fecha os compassos", () => {
    // milhares de frases: junta os problemas e confere uma vez só (um expect por nota estoura o tempo no CI)
    const problems: string[] = [];
    for (const inst of STUDY_INSTRUMENTS) {
      const [lo, hi] = rangeOf(inst);
      for (const key of CONCERT_KEYS)
        for (const s of STATIONS)
          for (const c of choices(s))
            for (let i = 0; i < 12; i++) {
              const p = s.build({ inst, key }, c, seeded(7 + i * 104729));
              const where = `${inst.id} ${key} ${s.id} ${JSON.stringify(c)}`;
              for (const n of writtenNotes(p)) {
                if (n.midi < lo || n.midi > hi) problems.push(`${where}: ${n.id} fora da extensão`);
                if (!fingeringFor(inst.mechanism, n.id)) problems.push(`${where}: sem digitação de ${n.id}`);
              }
              if (sum(p) !== p.measures * MEASURE)
                problems.push(`${where}: soma ${sum(p)} ≠ ${p.measures} compassos`);
              if (p.measures > 4) problems.push(`${where}: ${p.measures} compassos`);
              let pos = 0;
              for (const e of p.events) {
                if (e.on !== pos) problems.push(`${where}: evento em ${e.on}, esperado ${pos}`);
                // nenhuma nota atravessa a barra de compasso
                if (Math.floor(e.on / MEASURE) !== Math.floor((e.on + e.dur - 1) / MEASURE))
                  problems.push(`${where}: evento em ${e.on} atravessa a barra`);
                pos += e.dur;
              }
            }
    }
    expect(problems.slice(0, 20)).toEqual([]);
  }, 30_000);

  it("toda atividade varia: o sorteio dá frases diferentes em toda opção, tom e instrumento", () => {
    const print = (p: Phrase) => p.events.map((e) => `${e.note?.id}/${e.grace?.id}/${e.dur}`).join(" ");
    for (const inst of STUDY_INSTRUMENTS)
      for (const key of CONCERT_KEYS)
        for (const s of STATIONS.filter((s) => s.usesKey || key === "Bb"))
          for (const c of choices(s)) {
            const seen = new Set<string>();
            for (let i = 0; i < 20; i++) seen.add(print(s.build({ inst, key }, c, seeded(1 + i * 104729))));
            expect(seen.size, `${inst.id} ${key} ${s.id} ${JSON.stringify(c)}`).toBeGreaterThanOrEqual(3);
          }
  }, 30_000);

  it("a tônica escrita do naipe: Si♭ de concerto é Dó no trompete e Sol no sax alto", () => {
    expect(writtenKeyName(studyInstrumentById("trompete")!, "Bb")).toBe("Dó");
    expect(writtenKeyName(studyInstrumentById("sax-alto")!, "Bb")).toBe("Sol");
    expect(writtenKeyName(studyInstrumentById("flauta-doce")!, "Eb")).toBe("Mi♭");
    expect(writtenTonic(studyInstrumentById("trompete")!, "Bb").id).toBe("C4");
  });

  it("cada atividade tem endereço único e opções com valores únicos", () => {
    expect(new Set(STATIONS.map((s) => s.id)).size).toBe(STATIONS.length);
    for (const s of STATIONS) {
      for (const o of s.options) expect(new Set(o.values.map((v) => v.id)).size).toBe(o.values.length);
      expect(Object.keys(defaultChoice(s))).toEqual(s.options.map((o) => o.id));
    }
  });

  it("cromática: sustenidos subindo, bemóis descendo", () => {
    expect([61, 63, 66].map((m) => chromaticSpell(m, true).name)).toEqual(["Dó♯", "Ré♯", "Fá♯"]);
    expect([61, 63, 66].map((m) => chromaticSpell(m, false).name)).toEqual(["Ré♭", "Mi♭", "Sol♭"]);
  });

  it("pausas completam o compasso no tempo certo", () => {
    expect(restsFrom(24)).toEqual([{ on: 24, dur: 8 }]);
    expect(restsFrom(20)).toEqual([
      { on: 20, dur: 4 },
      { on: 24, dur: 8 },
    ]);
    expect(restsFrom(22)).toEqual([
      { on: 22, dur: 2 },
      { on: 24, dur: 8 },
    ]);
    expect(restsFrom(32)).toEqual([]);
  });

  it("acidentes: só o que foge da armadura; bequadro ao voltar no mesmo compasso", () => {
    const n = (id: string) => ({ note: parseNote(id), dur: 4 });
    // Fá maior (Si♭ na armadura): Si natural pede bequadro; o Si♭ seguinte no mesmo compasso, bemol
    const p = phrase([n("B4"), n("Bb4"), n("C5"), n("B4"), n("B4")], { acc: -1, steps: [4] });
    expect(displayAccidentals(p).main.slice(0, 5)).toEqual([0, -1, null, 0, 0]);
    const q = phrase([n("D4"), n("D#4"), n("D4"), n("E4"), n("Eb4")], { acc: 0, steps: [] });
    expect(displayAccidentals(q).main.slice(0, 5)).toEqual([null, 1, 0, null, -1]);
  });

  it("o exemplo: legato numa emissão só, staccato curto, glissando escorrega, crescendo sobe", () => {
    const trumpet = studyInstrumentById("trompete")!;
    const ctx = { inst: trumpet, key: "Bb" as const };
    const art = STATIONS.find((s) => s.id === "articulacoes")!;
    const legatoPhrase = art.build(ctx, { articulacao: "legato", ritmo: "seminimas" }, Math.random);
    const legato = perform(legatoPhrase, { bpm: 60, transpose: trumpet.transpose });
    expect(legato).toHaveLength(1);
    // a altura de concerto: a nota escrita do trompete um tom abaixo
    expect(legato[0]!.pitch[0]!.midi).toBe(legatoPhrase.events[0]!.note!.midi - 2);
    const stacc = perform(art.build(ctx, { articulacao: "staccato", ritmo: "seminimas" }, Math.random), {
      bpm: 60,
      transpose: trumpet.transpose,
    });
    expect(stacc).toHaveLength(7);
    expect(stacc[0]!.end - stacc[0]!.start).toBeLessThan(0.5);
    const gl = perform(
      STATIONS.find((s) => s.id === "glissando")!.build(
        ctx,
        { intervalo: "5", direcao: "sobe" },
        Math.random,
      ),
      { bpm: 60, transpose: 0, lead: 4 },
    );
    expect(gl).toHaveLength(2);
    expect(gl[0]!.start).toBe(4);
    expect(gl[0]!.pitch.map((x) => !!x.slide)).toEqual([false, false, true]);
    const cresc = perform(
      STATIONS.find((s) => s.id === "dinamicas")!.build(ctx, { dinamica: "cresc" }, Math.random),
      {
        bpm: 60,
        transpose: 0,
      },
    );
    expect(cresc).toHaveLength(1);
    expect(cresc[0]!.gain[0]!.value).toBeCloseTo(DYNAMIC_GAIN.p);
    expect(cresc[0]!.gain.at(-1)!.value).toBeGreaterThan(DYNAMIC_GAIN.mf);
    const grace = perform(
      STATIONS.find((s) => s.id === "apogiaturas")!.build(ctx, { tipo: "cima" }, Math.random),
      { bpm: 60, transpose: 0, lead: 4 },
    );
    // a apogiatura vem logo antes do tempo, e a nota principal cai no tempo
    expect(grace[0]!.start).toBeLessThan(4);
    expect(grace[0]!.pitch[1]!.at).toBe(4);
  });

  it("tremolo: uma língua por repetição na mesma nota; entre duas notas, um sopro só revezando", () => {
    const trumpet = studyInstrumentById("trompete")!;
    const ctx = { inst: trumpet, key: "Bb" as const };
    const trem = STATIONS.find((s) => s.id === "tremolo")!;
    const same = trem.build(ctx, { tipo: "mesma", tracos: "2" }, Math.random);
    expect(same.events.filter((e) => e.tremolo)).toHaveLength(3);
    const played = perform(same, { bpm: 60, transpose: 0 });
    // 3 mínimas com semicolcheias (8 cada) e a última mínima sem tremolo
    expect(played).toHaveLength(3 * 8 + 1);
    expect(played[1]!.start).toBeCloseTo(0.25);
    expect(played[0]!.end - played[0]!.start).toBeLessThan(0.25);
    expect(new Set(played.slice(0, 8).map((n) => n.pitch[0]!.midi)).size).toBe(1);

    const two = trem.build(ctx, { tipo: "duas", tracos: "1" }, Math.random);
    const first = two.events[0]!;
    expect(first.tremolo!.alt!.step - first.note!.step).toBe(2);
    const alternating = perform(two, { bpm: 60, transpose: 0 });
    // dois compassos de tremolo (um sopro cada) e a nota final
    expect(alternating).toHaveLength(3);
    expect(alternating[0]!.pitch.map((x) => x.midi).slice(0, 4)).toEqual([
      first.note!.midi,
      first.tremolo!.alt!.midi,
      first.note!.midi,
      first.tremolo!.alt!.midi,
    ]);
    expect(alternating[0]!.pitch).toHaveLength(8);
  });

  it("trinado: um sopro só, da principal para a de cima da escala, terminando na principal", () => {
    const clarinet = studyInstrumentById("clarinete")!;
    const ctx = { inst: clarinet, key: "Bb" as const };
    const tr = STATIONS.find((s) => s.id === "trinado")!;
    const only = tr.build(ctx, { comeco: "trinado", ritmo: "minimas" }, Math.random);
    const trills = only.events.filter((e) => e.trill);
    expect(trills).toHaveLength(3);
    for (const e of trills) expect(e.trill!.step - e.note!.step).toBe(1);
    const played = perform(only, { bpm: 60, transpose: 0 });
    // 3 trinados e a nota final
    expect(played).toHaveLength(4);
    const midis = played[0]!.pitch.map((x) => x.midi);
    expect(midis[0]).toBe(trills[0]!.note!.midi);
    expect(midis[1]).toBe(trills[0]!.trill!.midi);
    expect(midis.at(-1)).toBe(trills[0]!.note!.midi);
    expect(midis.length).toBeGreaterThanOrEqual(13);

    const measured = tr.build(ctx, { comeco: "medido", ritmo: "minimas" }, Math.random);
    // as semicolcheias ligadas (um sopro), o trinado, de novo, e a nota final
    expect(measured.slurs).toHaveLength(2);
    expect(perform(measured, { bpm: 60, transpose: 0 })).toHaveLength(5);
  });

  it("ligaduras de harmônicos: metais na mesma digitação por compasso; madeiras com a de cima", () => {
    const harm = STATIONS.find((s) => s.id === "harmonicos")!;
    for (const id of ["trompete", "trombone", "tuba", "bombardino"]) {
      const inst = studyInstrumentById(id)!;
      for (let i = 0; i < 20; i++) {
        const p = harm.build(
          { inst, key: "Bb" },
          { notas: "tres", ritmo: "seminimas" },
          seeded(3 + i * 7919),
        );
        expect(p.measures).toBe(4);
        expect(p.slurs).toHaveLength(3);
        // cada compasso: uma digitação escrita em cima e todas as notas da série dela
        for (let m = 0; m < 3; m++) {
          const evs = p.events.filter((e) => Math.floor(e.on / MEASURE) === m);
          const label = evs[0]!.label!;
          const series = HARMONIC_SERIES.find((h) => (id === "trombone" ? h.slide : h.valves) === label)!;
          for (const e of evs) expect(series.notes).toContain(e.note!.id);
          expect(new Set(evs.map((e) => e.note!.id)).size).toBe(3);
        }
      }
    }
    const sax = studyInstrumentById("sax-alto")!;
    const p = harm.build({ inst: sax, key: "Bb" }, { notas: "duas", ritmo: "seminimas" }, Math.random);
    const first = p.events.slice(0, 4).map((e) => e.note!.midi);
    expect(Math.abs(first[0]! - first[1]!)).toBe(12);
    const cl = harm.build(
      { inst: studyInstrumentById("clarinete")!, key: "Bb" },
      { notas: "duas", ritmo: "colcheias" },
      Math.random,
    );
    expect(Math.abs(cl.events[0]!.note!.midi - cl.events[1]!.note!.midi)).toBe(19);
  });

  it("síncope e contratempo: notas fora do tempo; termina numa nota longa", () => {
    const sync = STATIONS.find((s) => s.id === "sincope")!;
    const ctx = { inst: studyInstrumentById("trompete")!, key: "Bb" as const };
    for (let i = 0; i < 30; i++) {
      const contra = sync.build(ctx, { tipo: "contratempo" }, seeded(5 + i * 7919));
      // alguma nota começa no "e" (meio do tempo) logo depois de uma pausa
      expect(
        contra.events.some((e, k) => e.note && e.on % 4 === 2 && contra.events[k - 1]?.note === null),
      ).toBe(true);
      const sinc = sync.build(ctx, { tipo: "sincope" }, seeded(5 + i * 7919));
      // uma semínima que começa no "e" e atravessa o tempo
      expect(sinc.events.some((e) => e.note && e.on % 4 === 2 && e.dur === 4)).toBe(true);
      expect(sinc.events.at(-1)!.dur).toBe(16);
    }
  });

  it("pergunta e resposta: grupo A termina em aberto, grupo B na tônica", () => {
    const qa = STATIONS.find((s) => s.id === "pergunta-resposta")!;
    const inst = studyInstrumentById("sax-tenor")!;
    for (const tamanho of ["1", "2"])
      for (let i = 0; i < 20; i++) {
        const p = qa.build({ inst, key: "F" }, { tamanho, nivel: "3" }, seeded(11 + i * 7919));
        expect(p.measures).toBe(tamanho === "1" ? 2 : 4);
        const half = (p.measures / 2) * MEASURE;
        expect(p.events.find((e) => e.label === "Grupo A")!.on).toBe(0);
        expect(p.events.find((e) => e.label === "Grupo B")!.on).toBe(half);
        const tonic = writtenTonic(inst, "F");
        const pc = (m: number) => (m - tonic.midi + 120) % 12;
        const lastQ = p.events.filter((e) => e.note && e.on < half).at(-1)!;
        const lastA = p.events.filter((e) => e.note).at(-1)!;
        expect([2, 7]).toContain(pc(lastQ.note!.midi));
        expect(pc(lastA.note!.midi)).toBe(0);
      }
  });

  it("vibrato: reto e depois ondulando, no número de ondas por tempo", () => {
    const sax = studyInstrumentById("sax-alto")!;
    const vib = STATIONS.find((s) => s.id === "vibrato")!;
    const p = vib.build({ inst: sax, key: "Bb" }, { ondas: "3", entrada: "reto" }, Math.random);
    const played = perform(p, { bpm: 80, transpose: 0 });
    // meio compasso reto ligado ao meio compasso com vibrato: uma emissão por compasso
    expect(played).toHaveLength(2);
    expect(played[0]!.vibrato).toEqual({ start: 1.5, rate: 4, cents: expect.any(Number) });
    const free = perform(
      vib.build({ inst: sax, key: "Bb" }, { ondas: "livre", entrada: "sempre" }, Math.random),
      {
        bpm: 80,
        transpose: 0,
      },
    );
    expect(free[0]!.vibrato!.start).toBe(0);
    expect(free[0]!.vibrato!.rate).toBeGreaterThan(4);
    // fora da atividade de vibrato, o timbre decide
    const art = STATIONS.find((s) => s.id === "articulacoes")!.build(
      { inst: sax, key: "Bb" },
      { articulacao: "legato", ritmo: "seminimas" },
      Math.random,
    );
    expect(perform(art, { bpm: 60, transpose: 0 })[0]).not.toHaveProperty("vibrato");
  });
});
