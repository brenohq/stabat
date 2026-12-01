import { NoteStaff, SIGNATURE_STEP, SIGNATURE_X } from "../games/NoteStaff";
import { staffGeometry } from "../games/staffGeometry";
import { colorOf } from "../studies/chromaticLayout";
import { sheet } from "./controls";
import type { WrittenNote } from "../../lib/studies/notes";
import type { KeySignature } from "../../lib/studies/scales";
import { GROUPS, writtenFor, type TranspositionGroup } from "../../lib/studies/ear/transposition";

const S = 16;
const GAP = 64;
const RIGHT = 14;

/**
 * O coração da Percepção em grupo: o mesmo som de concerto escrito para cada grupo de transposição
 * (Si♭, Mi♭, Dó), cada um na sua pauta, com o nome das notas grande, nas cores do "Que nota é
 * essa?". Escondido, mostra a pauta vazia e "?" no lugar dos nomes.
 */
export function WrittenBoard({
  concert,
  signature,
  hidden = false,
  label,
}: {
  /** os sons de concerto, na ordem */
  concert: WrittenNote[];
  /** armadura de cada grupo (melodias numa tonalidade); sem ela, o acidente vai na nota */
  signature?: (g: TranspositionGroup) => KeySignature;
  hidden?: boolean;
  /** "Melodia", "Nota", "Intervalo" (para o leitor de tela) */
  label: string;
}) {
  const columns = GROUPS.map((g) => ({
    g,
    notes: concert.length ? writtenFor(concert, g) : [],
    sig: signature?.(g),
  }));
  // todas as pautas com a mesma altura e o mesmo lugar para a armadura
  const steps = columns.flatMap((c) => c.notes.map((n) => n.step));
  const top = Math.max(10, ...steps.map((s) => s + 2));
  const bottom = Math.min(-2, ...steps.map((s) => s - 2));
  const slots = Math.max(0, ...columns.map((c) => c.sig?.steps.length ?? 0));
  return (
    <div className="grid gap-3 lg:grid-cols-3" data-testid="written-board">
      {columns.map(({ g, notes, sig }) => (
        <GroupColumn
          key={g.id}
          group={g}
          notes={notes}
          signature={sig}
          slots={slots}
          frame={{ top, bottom }}
          hidden={hidden}
          label={label}
        />
      ))}
    </div>
  );
}

function GroupColumn({
  group,
  notes,
  signature,
  slots,
  frame,
  hidden,
  label,
}: {
  group: TranspositionGroup;
  notes: WrittenNote[];
  signature?: KeySignature;
  slots: number;
  frame: { top: number; bottom: number };
  hidden: boolean;
  label: string;
}) {
  const left = S * (SIGNATURE_X + slots * SIGNATURE_STEP) + 12;
  const n = Math.max(1, notes.length);
  const width = left + n * GAP + RIGHT;
  const geo = staffGeometry({ s: S, top: frame.top, bottom: frame.bottom, margin: 10, width });
  const xs = notes.map((_, i) => left + (i + 0.5) * GAP);
  const pct = (v: number) => `${(v / width) * 100}%`;
  const big = notes.length <= 2;
  return (
    <section
      className={`${sheet} flex flex-col gap-2 px-3 pt-3 pb-4`}
      data-testid="written-group"
      data-group={group.id}
      aria-label={group.label}
    >
      <header className="px-1">
        <h3 className="text-[20px] leading-tight text-[#1f2a44]">{group.label}</h3>
        <p className="text-[13px] text-[#5b6070]">{group.instruments.map((i) => i.name).join(" · ")}</p>
      </header>
      <div className="mx-auto w-full" style={{ maxWidth: Math.max(200, width * 1.15) }}>
        <NoteStaff
          geo={geo}
          xs={xs}
          label={hidden ? `${label}: escondida` : `${label}: ${notes.map((x) => x.name).join(", ")}`}
          signature={signature}
          notes={
            hidden
              ? []
              : notes.map((x) => ({ step: x.step, acc: signature ? 0 : x.acc, color: colorOf(x.letter) }))
          }
        />
        <div
          className="grid"
          style={{
            paddingLeft: pct(left),
            paddingRight: pct(RIGHT),
            gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`,
          }}
          data-testid="written-names"
        >
          {notes.map((x, i) => (
            <span
              key={i}
              className={`flex flex-col items-center font-display font-semibold whitespace-nowrap ${
                big ? "text-[clamp(28px,3.4vw,46px)]" : "text-[clamp(17px,1.9vw,26px)]"
              } leading-tight`}
              style={{ color: hidden ? "#c9bfa9" : colorOf(x.letter) }}
              data-testid="written-name"
            >
              {hidden ? "?" : x.name}
              <span
                aria-hidden
                className="mt-1 h-[4px] w-3/5 rounded-full"
                style={{ background: hidden ? "#e8e0cf" : colorOf(x.letter) }}
              />
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
