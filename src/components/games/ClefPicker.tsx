import { CLEFS, type Clef } from "../../lib/games/notes";
import { OptionPicker, type PickerGroup } from "../OptionPicker";
import { CLEF, F_CLEF } from "./bravura";

/** a clave desenhada com o glifo da Bravura (eixo y para cima: espelha), recortada justa */
const GLYPH: Record<Clef, { d: string; box: string }> = {
  treble: { d: CLEF, box: "-20 -1110 711 1780" },
  bass: { d: F_CLEF, box: "-25 -285 734 940" },
};

export function ClefIcon({ clef, className = "" }: { clef: Clef; className?: string }) {
  const g = GLYPH[clef];
  return (
    <svg viewBox={g.box} className={className} aria-hidden>
      <path d={g.d} transform="scale(1 -1)" fill="currentColor" />
    </svg>
  );
}

const GROUPS: PickerGroup[] = [
  {
    key: "clefs",
    options: CLEFS.map((c) => ({
      id: c.id,
      name: c.name,
      sub: c.detail,
      icon: (className: string) => <ClefIcon clef={c.id} className={className} />,
      iconClass: "bg-navy",
      softClass: "bg-navy/10 text-navy",
    })),
  },
];

/** seletor de clave do "Que nota é essa?", com o visual do seletor de parte */
export function ClefPicker({
  value,
  onChange,
  className = "",
}: {
  value: Clef;
  onChange: (clef: Clef) => void;
  className?: string;
}) {
  return (
    <OptionPicker
      id="game-clef"
      label="Clave"
      groups={GROUPS}
      value={value}
      onChange={(id) => id && onChange(id as Clef)}
      className={className}
    />
  );
}
