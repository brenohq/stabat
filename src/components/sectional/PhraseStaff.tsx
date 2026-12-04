import type { ReactNode } from "react";
import {
  BRAVURA_SPACE,
  CLEF,
  DOT,
  FLAG_16TH,
  FLAG_8TH,
  FLAT,
  HEAD_BLACK,
  HEAD_HALF,
  HEAD_WIDTH,
  NATURAL,
  REST_8TH,
  REST_HALF,
  REST_QUARTER,
  REST_WHOLE,
  REST_WIDTH,
  SHARP,
  TIME_SIG_4,
  TIME_SIG_WIDTH,
  WHOLE,
  WHOLE_WIDTH,
} from "../games/bravura";
import type { Accidental } from "../../lib/studies/notes";
import {
  BEAT,
  DYNAMICS,
  MEASURE,
  displayAccidentals,
  type Dynamic,
  type Phrase,
  type PhraseEvent,
} from "../../lib/studies/sectional/phrase";

/*
 * A pauta do Ensaio de naipes: clave de sol, armadura, 4/4 e a frase com ritmo, alturas, acidentes,
 * articulações, ligaduras, dinâmicas (letras e "garfos"), glissandos, apogiaturas, tremolos (traços na
 * haste; entre duas notas, barras soltas), trinado ("tr" e linha ondulada) e vibrato (linha ondulada, uma onda por pulso). Glifos da
 * Bravura (como no "Bate o ritmo"); hastes, barras, ligaduras e garfos desenhados. As notas ficam
 * espaçadas pelo tempo. Papel claro sempre (cores fixas).
 */
const S = 12;
const HALF = S / 2;
const K = S / BRAVURA_SPACE;
const INK = "#151515";
const HEAD = HEAD_WIDTH * K;
const STEM = 3.5 * S;
const STEM_W = 0.12 * S;
const BEAM = 0.5 * S;
const LINE = 1.1;
/** antes da 1ª nota do compasso: lugar para acidente e apogiatura */
const LEFT = 2.6 * S;
const PAD = 1.6 * S;
const DYN_H = 30;
/** lugar em cima da pauta para o vibrato, o trinado e os textos (digitação, grupo) */
const VIB_H = 22;

/** glifo da Bravura (eixo y para cima); `mirror` vira de cabeça para baixo (bandeirola de haste para baixo) */
const glyph = (d: string, x: number, y: number, k = K, fill = "currentColor", mirror = false) => (
  <path d={d} fill={fill} transform={`translate(${x} ${y}) scale(${k} ${mirror ? k : -k})`} />
);
const accGlyph = (a: Accidental) => (a > 0 ? SHARP : a < 0 ? FLAT : NATURAL);

/** a nota curta divide o tempo com outra nota curta (fica com barra, sem bandeirola) */
const beamed = (p: Phrase, e: PhraseEvent) =>
  p.events.filter((x) => x.note && x.dur < BEAT && Math.floor(x.on / BEAT) === Math.floor(e.on / BEAT))
    .length >= 2;

/** largura de cada semicolcheia: cabe a nota mais apertada (com acidente e apogiatura) */
function unitOf(p: Phrase, acc: ReturnType<typeof displayAccidentals>): number {
  let unit = 13;
  p.events.forEach((e, i) => {
    if (!e.note) return;
    const need =
      HEAD +
      6 +
      (acc.main[i] !== null ? 1.1 * S : 0) +
      (e.grace ? 1.9 * S : 0) +
      (e.tremolo && !e.tremolo.alt && e.dur <= BEAT ? 1.2 * S : 0) +
      // colcheia sozinha: a bandeirola não pode encostar no que vem depois
      (e.dur < BEAT && !beamed(p, e) ? 1.4 * S : 0);
    unit = Math.max(unit, need / Math.min(e.dur, BEAT));
  });
  return unit;
}

export function PhraseStaff({
  phrase: p,
  perRow,
  label,
}: {
  phrase: Phrase;
  /** compassos por linha */
  perRow: number;
  label: string;
}) {
  const acc = displayAccidentals(p);
  const unit = unitOf(p, acc);
  const mw = LEFT + MEASURE * unit + PAD;
  const sig = p.signature;
  const sigX = 8 + 3.3 * S;
  const sigEnd = sigX + sig.steps.length * 1.05 * S;
  const timeX = sigEnd + 0.5 * S;
  const headerFirst = timeX + TIME_SIG_WIDTH * K + 0.8 * S;
  const headerRest = sigEnd + 0.8 * S;
  const rows = Math.ceil(p.measures / perRow);
  const width = headerFirst + Math.min(perRow, p.measures) * mw + 6;

  // altura de cada linha: as notas mais altas/baixas com haste e marcas, e as linhas de dinâmica/nomes
  const steps = p.events
    .flatMap((e) => [e.note?.step, e.grace?.step, e.tremolo?.alt?.step])
    .filter((s): s is number => s !== undefined);
  const topStep = Math.max(12, ...steps.map((s) => s + 9));
  const bottomStep = Math.min(-4, ...steps.map((s) => s - 6));
  const vibH = p.events.some((e) => e.vibrato !== undefined || e.trill || e.label) ? VIB_H : 0;
  const staffH = (topStep - bottomStep) * HALF;
  const sysH = vibH + staffH + DYN_H + 8;
  const height = rows * sysH;
  const yOf = (row: number, step: number) => row * sysH + vibH + 4 + (topStep - step) * HALF;
  const dynY = (row: number) => yOf(row, bottomStep) + 16;

  const rowOf = (on: number) => Math.floor(Math.floor(on / MEASURE) / perRow);
  const measureX = (m: number) => {
    const row = Math.floor(m / perRow);
    return (row === 0 ? headerFirst : headerRest) + (m - row * perRow) * mw;
  };
  const xOf = (on: number) => {
    const m = Math.floor(on / MEASURE);
    return measureX(m) + LEFT + (on - m * MEASURE) * unit;
  };
  const rowEnd = (row: number) => measureX(Math.min(p.measures, (row + 1) * perRow) - 1) + mw;
  const at = (i: number) => {
    const e = p.events[i]!;
    const row = rowOf(e.on);
    return { e, row, x: xOf(e.on), y: e.note ? yOf(row, e.note.step) : 0 };
  };

  // hastes: para cima abaixo da linha do meio; grupos de colcheias pela média
  const beamGroups: number[][] = [];
  const inGroup = new Map<number, number>();
  for (let b = 0; b < (p.measures * MEASURE) / BEAT; b++) {
    const g = p.events
      .map((e, i) => [e, i] as const)
      .filter(([e]) => e.note && e.dur < BEAT && Math.floor(e.on / BEAT) === b)
      .map(([, i]) => i);
    if (g.length >= 2) {
      g.forEach((i) => inGroup.set(i, beamGroups.length));
      beamGroups.push(g);
    }
  }
  const avg = (is: number[]) => is.reduce((a, i) => a + p.events[i]!.note!.step, 0) / is.length;
  const stemUp = (i: number) => {
    const g = inGroup.get(i);
    const e = p.events[i]!;
    const alt = e.tremolo?.alt;
    return (g !== undefined ? avg(beamGroups[g]!) : alt ? (e.note!.step + alt.step) / 2 : e.note!.step) < 4;
  };
  const stemX = (i: number) => (stemUp(i) ? at(i).x + HEAD / 2 - STEM_W : at(i).x - HEAD / 2);
  /** ponta da haste (sem barra): chega pelo menos à linha do meio */
  const stemTip = (i: number) => {
    const { y, row } = at(i);
    const mid = yOf(row, 4);
    return stemUp(i) ? Math.min(y - STEM, mid) : Math.max(y + STEM, mid);
  };
  const beamY = beamGroups.map((g) =>
    stemUp(g[0]!) ? Math.min(...g.map(stemTip)) : Math.max(...g.map(stemTip)),
  );

  const out: ReactNode[] = [];

  // pautas, claves, armaduras, fórmula e barras
  for (let row = 0; row < rows; row++) {
    const y = (st: number) => yOf(row, st);
    const end = rowEnd(row);
    out.push(
      <g key={`staff${row}`}>
        {[0, 2, 4, 6, 8].map((st) => (
          <line key={st} x1={4} x2={end} y1={y(st)} y2={y(st)} stroke={INK} strokeWidth={LINE} />
        ))}
        {glyph(CLEF, 8, y(2), K, INK)}
        {sig.steps.map((st, i) => (
          <g key={i}>{glyph(sig.acc > 0 ? SHARP : FLAT, sigX + i * 1.05 * S, y(st), K, INK)}</g>
        ))}
        {row === 0 && (
          <>
            {glyph(TIME_SIG_4, timeX, y(6), K, INK)}
            {glyph(TIME_SIG_4, timeX, y(2), K, INK)}
          </>
        )}
      </g>,
    );
  }
  for (let m = 0; m < p.measures; m++) {
    const row = Math.floor(m / perRow);
    const x = measureX(m) + mw;
    const top = yOf(row, 8);
    const h = yOf(row, 0) - top;
    out.push(
      m === p.measures - 1 ? (
        <g key={`bar${m}`}>
          <line x1={x - 7} x2={x - 7} y1={top} y2={top + h} stroke={INK} strokeWidth={LINE} />
          <rect x={x - 4.5} y={top} width={4.5} height={h} fill={INK} />
        </g>
      ) : (
        <line key={`bar${m}`} x1={x} x2={x} y1={top} y2={top + h} stroke={INK} strokeWidth={LINE} />
      ),
    );
  }

  // notas e pausas
  p.events.forEach((e, i) => {
    const { row, x, y } = at(i);
    if (e.label)
      out.push(
        <text
          key={`label${i}`}
          x={x - HEAD / 2}
          y={yOf(row, topStep) - VIB_H / 2 + 6}
          fontSize={14}
          fontWeight={700}
          fill={INK}
          data-testid="phrase-label"
        >
          {e.label}
        </text>,
      );
    if (!e.note) {
      const d = e.dur >= 16 ? REST_WHOLE : e.dur >= 8 ? REST_HALF : e.dur >= 4 ? REST_QUARTER : REST_8TH;
      out.push(
        <g key={`r${i}`} color={INK} data-testid="phrase-rest">
          {glyph(d, x - (REST_WIDTH * K) / 2, yOf(row, e.dur >= 16 ? 6 : 4))}
        </g>,
      );
      return;
    }
    const n = e.note;
    const alt = e.tremolo?.alt;
    // tremolo entre duas notas: cada uma escrita com metade do valor
    const whole = e.dur >= 16 && !alt;
    const hw = whole ? WHOLE_WIDTH * K : HEAD;
    const ledgers: number[] = [];
    for (let st = -2; st >= n.step; st -= 2) ledgers.push(st);
    for (let st = 10; st <= n.step; st += 2) ledgers.push(st);
    const up = stemUp(i);
    const sx = stemX(i);
    const g = inGroup.get(i);
    const tip = g !== undefined ? beamY[g]! : stemTip(i);
    const a = acc.main[i];
    out.push(
      <g
        key={`n${i}`}
        color={INK}
        data-testid="phrase-note"
        data-name={n.name}
        data-articulation={e.art ?? ""}
      >
        {ledgers.map((st) => (
          <line
            key={st}
            x1={x - hw / 2 - 0.4 * S}
            x2={x + hw / 2 + 0.4 * S}
            y1={yOf(row, st)}
            y2={yOf(row, st)}
            stroke={INK}
            strokeWidth={LINE}
          />
        ))}
        {a !== null && a !== undefined && glyph(accGlyph(a), x - hw / 2 - 1.05 * S, y)}
        {glyph(whole ? WHOLE : e.dur >= (alt ? 16 : 8) ? HEAD_HALF : HEAD_BLACK, x - hw / 2, y)}
        {!whole &&
          !alt &&
          (up ? (
            <rect x={sx} y={tip} width={STEM_W} height={y - tip - 0.2 * S} fill="currentColor" />
          ) : (
            <rect x={sx} y={y + 0.2 * S} width={STEM_W} height={tip - y - 0.2 * S} fill="currentColor" />
          ))}
        {[3, 6, 12].includes(e.dur) && glyph(DOT, x + hw / 2 + 0.35 * S, n.step % 2 ? y : y - HALF)}
        {e.dur < BEAT &&
          g === undefined &&
          (up
            ? glyph(e.dur === 1 ? FLAG_16TH : FLAG_8TH, sx, tip)
            : glyph(e.dur === 1 ? FLAG_16TH : FLAG_8TH, sx, tip, K, "currentColor", true))}
        {e.tremolo && !alt && (
          <Strokes
            count={e.tremolo.strokes}
            x={sx + STEM_W / 2}
            y={up ? (y + tip) / 2 - 0.3 * S : (y + tip) / 2 + 0.3 * S}
          />
        )}
        {e.art && <ArticulationMark art={e.art} x={x} step={n.step} up={up} y={(st) => yOf(row, st)} />}
      </g>,
    );
    if (alt) {
      const x2 = xOf(e.on + e.dur / 2);
      const y2 = yOf(row, alt.step);
      const sx2 = up ? x2 + HEAD / 2 - STEM_W : x2 - HEAD / 2;
      const tip2 = up ? Math.min(y2 - STEM, yOf(row, 4)) : Math.max(y2 + STEM, yOf(row, 4));
      // as duas hastes chegam juntas na altura das barras
      const reach = up ? Math.min(tip, tip2) : Math.max(tip, tip2);
      const altLedgers: number[] = [];
      for (let st = -2; st >= alt.step; st -= 2) altLedgers.push(st);
      for (let st = 10; st <= alt.step; st += 2) altLedgers.push(st);
      const a2 = acc.alt[i];
      out.push(
        <g
          key={`alt${i}`}
          color={INK}
          fill={INK}
          data-testid="phrase-tremolo"
          data-strokes={e.tremolo!.strokes}
          data-alt={alt.name}
        >
          {altLedgers.map((st) => (
            <line
              key={st}
              x1={x2 - HEAD / 2 - 0.4 * S}
              x2={x2 + HEAD / 2 + 0.4 * S}
              y1={yOf(row, st)}
              y2={yOf(row, st)}
              stroke={INK}
              strokeWidth={LINE}
            />
          ))}
          {a2 !== null && a2 !== undefined && glyph(accGlyph(a2), x2 - HEAD / 2 - 1.05 * S, y2)}
          {glyph(HEAD_HALF, x2 - HEAD / 2, y2)}
          {/* as hastes das duas notas até a altura das barras */}
          {up ? (
            <>
              <rect x={sx} y={reach} width={STEM_W} height={y - reach - 0.2 * S} />
              <rect x={sx2} y={reach} width={STEM_W} height={y2 - reach - 0.2 * S} />
            </>
          ) : (
            <>
              <rect x={sx} y={y + 0.2 * S} width={STEM_W} height={reach - y - 0.2 * S} />
              <rect x={sx2} y={y2 + 0.2 * S} width={STEM_W} height={reach - y2 - 0.2 * S} />
            </>
          )}
          {/* barras soltas entre as hastes (sem encostar nelas) */}
          {Array.from({ length: e.tremolo!.strokes }, (_, k) => {
            const by = up ? reach + 0.6 * S + k * BEAM * 1.5 : reach - 0.6 * S - BEAM - k * BEAM * 1.5;
            return <rect key={k} x={sx + 0.9 * S} y={by} width={sx2 - sx - 1.8 * S + STEM_W} height={BEAM} />;
          })}
        </g>,
      );
    }
    if (e.vibrato !== undefined || e.trill) {
      const x1 = x - hw / 2;
      const end = Math.min(xOf(e.on) + e.dur * unit, measureX(Math.floor(e.on / MEASURE)) + mw) - 1.6 * S;
      const y = yOf(row, topStep) - VIB_H / 2 + 2;
      out.push(
        e.trill ? (
          <OrnamentLine
            key={`tr${i}`}
            x1={x1}
            x2={end}
            y={y}
            trill
            testid="phrase-trill"
            data={e.trill.name}
          />
        ) : (
          <OrnamentLine
            key={`vib${i}`}
            x1={x1}
            x2={end}
            y={y}
            waves={e.vibrato ? (e.vibrato * e.dur) / BEAT : undefined}
            testid="phrase-vibrato"
            data={e.vibrato ? String((e.vibrato * e.dur) / BEAT) : "livre"}
          />
        ),
      );
    }
    if (e.grace)
      out.push(
        <Grace key={`g${i}`} e={e} acc={acc.grace[i] ?? null} x={x - hw / 2} y={(st) => yOf(row, st)} />,
      );
    if (e.dynamic)
      out.push(
        <DynamicText key={`dyn${i}`} x={x - hw / 2} y={dynY(row)}>
          {e.dynamic}
        </DynamicText>,
      );
  });

  // barras de colcheia e semicolcheia
  beamGroups.forEach((g, gi) => {
    const y = beamY[gi]!;
    const up = stemUp(g[0]!);
    const a = stemX(g[0]!);
    const b = stemX(g.at(-1)!) + STEM_W;
    const second: [number, number][] = [];
    for (let k = 0; k + 1 < g.length; k++)
      if (p.events[g[k]!]!.dur === 1 && p.events[g[k + 1]!]!.dur === 1)
        second.push([stemX(g[k]!), stemX(g[k + 1]!) + STEM_W]);
    const dy = up ? 1 : -1;
    out.push(
      <g key={`beam${gi}`} fill={INK}>
        <rect x={a} y={up ? y : y - BEAM} width={b - a} height={BEAM} />
        {second.map(([s0, s1], k) => (
          <rect key={k} x={s0} y={(up ? y : y - BEAM) + dy * BEAM * 1.5} width={s1 - s0} height={BEAM} />
        ))}
      </g>,
    );
  });

  // ligaduras (partidas na troca de linha)
  p.slurs.forEach(([from, to], si) => {
    const a = at(from);
    const b = at(to);
    const below = stemUp(from);
    const span = p.events.slice(from, to + 1).filter((e) => e.note);
    for (let row = a.row; row <= b.row; row++) {
      const x1 = row === a.row ? a.x + (from === to ? 0 : 2) : headerRest - 4;
      const x2 = row === b.row ? b.x - 2 : rowEnd(row) - 4;
      const ys = span.filter((e) => rowOf(e.on) === row).map((e) => yOf(row, e.note!.step));
      const tie = a.e.note!.midi === b.e.note!.midi && to === from + 1;
      const yEdge = below ? Math.max(...ys) + (tie ? 0.7 : 1.1) * S : Math.min(...ys) - (tie ? 0.7 : 1.1) * S;
      out.push(
        <Curve
          key={`slur${si}-${row}`}
          x1={x1 + (tie ? HEAD / 2 : 0)}
          x2={x2 - (tie ? HEAD / 2 : 0)}
          y={yEdge}
          below={below}
        />,
      );
    }
  });

  // glissandos
  p.glissandos.forEach(([from, to], gi) => {
    const a = at(from);
    const b = at(to);
    if (a.row !== b.row) return;
    const x1 = a.x + HEAD / 2 + 0.4 * S;
    const x2 = b.x - HEAD / 2 - (acc.main[to] !== null ? 1.4 * S : 0.4 * S);
    const angle = (Math.atan2(b.y - a.y, x2 - x1) * 180) / Math.PI;
    out.push(
      <g key={`gl${gi}`} data-testid="phrase-gliss">
        <line x1={x1} y1={a.y} x2={x2} y2={b.y} stroke={INK} strokeWidth={1.6} />
        <text
          x={(x1 + x2) / 2}
          y={(a.y + b.y) / 2 - 5}
          textAnchor="middle"
          fontSize={11}
          fontStyle="italic"
          fill={INK}
          transform={`rotate(${angle} ${(x1 + x2) / 2} ${(a.y + b.y) / 2})`}
        >
          gliss.
        </text>
      </g>,
    );
  });

  // crescendo e diminuendo (garfos), com a dinâmica de chegada quando a nota seguinte não tem uma
  p.hairpins.forEach((h, hi) => {
    const a = at(h.from);
    const b = at(h.to);
    const next = p.events[h.to + 1];
    const endPos = b.e.on + b.e.dur;
    let from: Dynamic = "mf";
    for (const e of p.events.slice(0, h.from + 1)) if (e.dynamic) from = e.dynamic;
    const cresc = DYNAMICS.indexOf(from) < DYNAMICS.indexOf(h.end);
    const lastX =
      next && rowOf(next.on) === b.row
        ? xOf(next.on) - HEAD
        : xOf(Math.min(endPos, p.measures * MEASURE) - 1);
    for (let row = a.row; row <= b.row; row++) {
      const x1 = (row === a.row ? a.x : headerRest) + (row === a.row && a.e.dynamic ? 1.9 * S : 0);
      const x2 = row === b.row ? lastX - (next?.dynamic ? 0.6 * S : 1.6 * S) : rowEnd(row) - 6;
      const y = dynY(row) - 5;
      const open = 6;
      const [l, r] = cresc ? [0, open] : [open, 0];
      out.push(
        <path
          key={`hp${hi}-${row}`}
          d={`M${x1} ${y - l} L${x2} ${y - r} M${x1} ${y + l} L${x2} ${y + r}`}
          fill="none"
          stroke={INK}
          strokeWidth={1.3}
          data-testid="phrase-hairpin"
          data-kind={cresc ? "cresc" : "dim"}
        />,
      );
      if (row === b.row && !next?.dynamic)
        out.push(
          <DynamicText key={`hpend${hi}`} x={x2 + 0.4 * S} y={dynY(row)}>
            {h.end}
          </DynamicText>,
        );
    }
  });

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      className="mx-auto block h-auto w-full select-none"
      style={{ maxWidth: width * 1.5 }}
      data-testid="phrase-staff"
    >
      {out}
    </svg>
  );
}

/** "pp", "mf"… em itálico negrito, como nas partituras */
function DynamicText({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <text
      x={x}
      y={y}
      fontFamily="'Times New Roman', Times, serif"
      fontStyle="italic"
      fontWeight={700}
      fontSize={19}
      fill={INK}
      data-testid="phrase-dynamic"
    >
      {children}
    </text>
  );
}

/** ligadura: um arco cheio, mais grosso no meio */
function Curve({ x1, x2, y, below }: { x1: number; x2: number; y: number; below: boolean }) {
  const d = below ? 1 : -1;
  const h = Math.min(1.1 * S, 0.4 * S + (x2 - x1) * 0.03);
  const mid = (x1 + x2) / 2;
  return (
    <path
      d={`M${x1} ${y} Q${mid} ${y + d * h * 2} ${x2} ${y} Q${mid} ${y + d * (h * 2 - 2.5)} ${x1} ${y}Z`}
      fill={INK}
      data-testid="phrase-slur"
    />
  );
}

/** ponto, traço, acento ou marcato, do lado oposto à haste (fora das linhas) */
function ArticulationMark({
  art,
  x,
  step,
  up,
  y,
}: {
  art: NonNullable<PhraseEvent["art"]>;
  x: number;
  step: number;
  up: boolean;
  y: (step: number) => number;
}) {
  const dir = up ? -1 : 1; // haste para cima → marca embaixo
  let st = step + dir * (art === "accent" || art === "marcato" ? 3 : 2);
  // dentro da pauta, nunca em cima de uma linha
  if (st >= 0 && st <= 8 && st % 2 === 0) st += dir;
  if (art === "accent" || art === "marcato") {
    // acento e marcato ficam fora da pauta
    if (dir < 0) st = Math.min(st, -2);
    else st = Math.max(st, 10);
  }
  const cy = y(st);
  if (art === "staccato") return <circle cx={x} cy={cy} r={0.2 * S} fill={INK} />;
  if (art === "tenuto")
    return <rect x={x - 0.6 * S} y={cy - 0.08 * S} width={1.2 * S} height={0.16 * S} fill={INK} />;
  if (art === "accent")
    return (
      <path
        d={`M${x - 0.7 * S} ${cy - 0.4 * S} L${x + 0.7 * S} ${cy} L${x - 0.7 * S} ${cy + 0.4 * S}`}
        fill="none"
        stroke={INK}
        strokeWidth={1.5}
      />
    );
  // marcato: "^" em cima, "v" embaixo
  const v = dir < 0 ? -1 : 1;
  return (
    <path
      d={`M${x - 0.55 * S} ${cy + v * 0.45 * S} L${x} ${cy - v * 0.5 * S} L${x + 0.55 * S} ${cy + v * 0.45 * S}`}
      fill="none"
      stroke={INK}
      strokeWidth={2}
      strokeLinejoin="miter"
    />
  );
}

/** apogiatura: nota pequena cortada, ligada à principal */
function Grace({
  e,
  acc,
  x,
  y,
}: {
  e: PhraseEvent;
  acc: Accidental | null;
  /** borda esquerda da nota principal */
  x: number;
  y: (step: number) => number;
}) {
  const g = e.grace!;
  const k = K * 0.62;
  const hw = HEAD_WIDTH * k;
  const gx = x - 0.5 * S - hw;
  const gy = y(g.step);
  const sx = gx + hw - STEM_W * 0.8;
  const tip = gy - 2.4 * S;
  const ledgers: number[] = [];
  for (let st = -2; st >= g.step; st -= 2) ledgers.push(st);
  for (let st = 10; st <= g.step; st += 2) ledgers.push(st);
  const mainY = y(e.note!.step);
  return (
    <g color={INK} data-testid="phrase-grace">
      {ledgers.map((st) => (
        <line key={st} x1={gx - 3} x2={gx + hw + 3} y1={y(st)} y2={y(st)} stroke={INK} strokeWidth={LINE} />
      ))}
      {acc !== null && glyph(accGlyph(acc), gx - 0.8 * S, gy, k)}
      {glyph(HEAD_BLACK, gx, gy, k)}
      <rect x={sx} y={tip} width={STEM_W * 0.8} height={gy - tip - 1} fill="currentColor" />
      {glyph(FLAG_8TH, sx, tip, k)}
      <line
        x1={sx - 0.55 * S}
        y1={tip + 1.4 * S}
        x2={sx + 0.75 * S}
        y2={tip + 0.4 * S}
        stroke={INK}
        strokeWidth={1.1}
      />
      <path
        d={`M${gx + hw / 2} ${gy + 0.55 * S} Q${(gx + x) / 2 + 2} ${Math.max(gy, mainY) + 1.3 * S} ${x + 1} ${mainY + 0.6 * S}`}
        fill="none"
        stroke={INK}
        strokeWidth={1}
      />
    </g>
  );
}

/** os traços do tremolo atravessando a haste, inclinados como uma barra */
function Strokes({ count, x, y }: { count: number; x: number; y: number }) {
  const w = 1.5 * S;
  const h = 0.4 * S;
  const tilt = 0.35 * S;
  const gap = 0.75 * S;
  const top = y - ((count - 1) * gap) / 2;
  return (
    <g fill={INK} data-testid="phrase-tremolo" data-strokes={count}>
      {Array.from({ length: count }, (_, k) => {
        const cy = top + k * gap;
        return (
          <path
            key={k}
            d={`M${x - w / 2} ${cy + tilt / 2} L${x + w / 2} ${cy - tilt / 2} L${x + w / 2} ${cy - tilt / 2 + h} L${x - w / 2} ${cy + tilt / 2 + h}Z`}
          />
        );
      })}
    </g>
  );
}

/**
 * "vib." ou "tr" e a linha ondulada sobre a nota: no vibrato medido, uma onda por pulso; no livre e
 * no trinado, ondas miúdas
 */
function OrnamentLine({
  x1,
  x2,
  y,
  waves,
  trill = false,
  testid,
  data,
}: {
  x1: number;
  x2: number;
  y: number;
  waves?: number;
  trill?: boolean;
  testid: string;
  data: string;
}) {
  const start = x1 + (trill ? 1.7 * S : 2.4 * S);
  const n = Math.max(1, waves ?? Math.round(((x2 - start) / S) * (trill ? 1.3 : 0.9)));
  const w = (x2 - start) / n;
  const amp = (trill ? 0.25 : 0.35) * S;
  let d = `M${start} ${y}`;
  for (let k = 0; k < n; k++) {
    const a = start + k * w;
    d += ` Q${a + w / 4} ${y - amp * 2} ${a + w / 2} ${y} Q${a + (3 * w) / 4} ${y + amp * 2} ${a + w} ${y}`;
  }
  return (
    <g data-testid={testid} data-value={data}>
      {trill ? (
        <text
          x={x1}
          y={y + 5}
          fontFamily="'Times New Roman', Times, serif"
          fontStyle="italic"
          fontWeight={700}
          fontSize={17}
          fill={INK}
        >
          tr
        </text>
      ) : (
        <text x={x1} y={y + 4} fontSize={12} fontStyle="italic" fill={INK}>
          vib.
        </text>
      )}
      <path d={d} fill="none" stroke={INK} strokeWidth={trill ? 1.2 : 1.4} />
    </g>
  );
}
