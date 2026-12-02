import { useMemo } from "react";
import { FAMILY_LABEL, byFamily } from "../lib/parts";
import type { Part } from "../lib/types";
import { FAMILY_COLOR, FAMILY_SOFT } from "./familyColor";
import { InstrumentIcon } from "./InstrumentIcon";
import { OptionPicker, type PickerGroup } from "./OptionPicker";

interface Props {
  /** id do botão (os testes usam) */
  id: string;
  /** nome acessível e título do painel no celular */
  label: string;
  parts: Part[];
  value: string | null;
  onChange: (id: string | null) => void;
  placeholder?: string;
  /** oferece "Limpar escolha" quando há valor */
  clearable?: boolean;
  className?: string;
}

/** Seletor de parte: botão com a parte escolhida e lista agrupada por família. */
export function PartPicker({ parts, placeholder = "Escolher parte", ...rest }: Props) {
  const groups = useMemo<PickerGroup[]>(
    () =>
      byFamily(parts).map(([f, ps]) => ({
        key: f,
        label: FAMILY_LABEL[f],
        swatch: FAMILY_COLOR[f],
        options: ps.map((p) => ({
          id: p.id,
          name: p.name,
          sub: FAMILY_LABEL[f],
          icon: (className: string) => <InstrumentIcon name={p.name} className={className} />,
          iconClass: FAMILY_COLOR[f],
          softClass: FAMILY_SOFT[f],
        })),
      })),
    [parts],
  );
  return <OptionPicker groups={groups} placeholder={placeholder} {...rest} />;
}
