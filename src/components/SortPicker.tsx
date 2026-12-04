import type { ReactNode } from "react";
import { SORT_ORDERS, isSortOrder, type SortOrder } from "../lib/sorting";
import { OptionPicker, type PickerGroup } from "./OptionPicker";

/** estrelinha: "novos primeiro" (lembra o selo "Novo") */
function NewestIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path
        d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
      <path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" fill="currentColor" />
    </svg>
  );
}

/** "A Z" com a seta para baixo: ordem alfabética */
function AlphaIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <text x="2" y="10.5" fontSize="10" fontWeight="700" fontFamily="Inter, sans-serif" fill="currentColor">
        A
      </text>
      <text
        x="2.5"
        y="21.5"
        fontSize="10"
        fontWeight="700"
        fontFamily="Inter, sans-serif"
        fill="currentColor"
      >
        Z
      </text>
      <path
        d="M17 4v15m-3.5-3.5L17 19l3.5-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const ICON: Record<SortOrder, (className: string) => ReactNode> = {
  newest: (c) => <NewestIcon className={c} />,
  alpha: (c) => <AlphaIcon className={c} />,
};

const GROUPS: PickerGroup[] = [
  {
    key: "orders",
    options: SORT_ORDERS.map((o) => ({
      id: o.id,
      name: o.label,
      sub: o.detail,
      short: o.short,
      icon: ICON[o.id],
      iconClass: "bg-navy",
      softClass: "bg-ink/10 text-ink",
    })),
  },
];

/** ordem do repertório (home e /quarteto), com o visual do seletor de parte */
export function SortPicker({
  value,
  onChange,
  className = "",
}: {
  value: SortOrder;
  onChange: (order: SortOrder) => void;
  className?: string;
}) {
  return (
    <OptionPicker
      id="sort"
      label="Ordenar arranjos"
      groups={GROUPS}
      value={value}
      onChange={(id) => isSortOrder(id) && onChange(id)}
      compactOnMobile
      className={className}
    />
  );
}
