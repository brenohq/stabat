import type { ReactNode } from "react";
import { Button, SwapLabel } from "../ui";
import { MetronomeIcon, PauseIcon, PlayIcon } from "../icons";
import { CONCERT_KEYS, keyName, type ConcertKey } from "../../lib/studies/ear/transposition";

/** papel de partitura, como nas outras lições */
export const sheet = "rounded-xl border border-[#e8e0cf] bg-paper text-paper-ink";

/** um rótulo pequeno em cima de um controle */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 text-xs font-medium text-muted">
      <span aria-hidden>{label}</span>
      {children}
    </div>
  );
}

/** escolha única em botões lado a lado */
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <Field label={label}>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <Button
            key={o.value}
            role="radio"
            aria-checked={o.value === value}
            aria-pressed={undefined}
            on={o.value === value}
            onClick={() => onChange(o.value)}
            className="!text-[15px]"
          >
            {o.label}
          </Button>
        ))}
      </div>
    </Field>
  );
}

/** a tonalidade de concerto (o que a caixa toca) */
export function KeyPicker({ value, onChange }: { value: ConcertKey; onChange: (k: ConcertKey) => void }) {
  return (
    <Segmented
      label="Tom (som de concerto)"
      value={value}
      options={CONCERT_KEYS.map((k) => ({ value: k, label: keyName(k) }))}
      onChange={onChange}
    />
  );
}

/** − valor + */
export function Stepper({
  label,
  value,
  min,
  max,
  step = 1,
  format = String,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <Field label={label}>
      <div className="flex items-center gap-1" role="group" aria-label={label}>
        <Button aria-label={`${label}: menos`} disabled={value <= min} onClick={() => onChange(value - step)}>
          −
        </Button>
        <span
          className="min-w-[72px] text-center text-[15px] text-ink tabular-nums"
          data-testid="stepper-value"
        >
          {format(value)}
        </span>
        <Button aria-label={`${label}: mais`} disabled={value >= max} onClick={() => onChange(value + step)}>
          +
        </Button>
      </div>
    </Field>
  );
}

export function TempoControls({
  bpm,
  onBpm,
  metronome,
  onMetronome,
}: {
  bpm: number;
  onBpm: (v: number) => void;
  metronome?: boolean;
  onMetronome?: (v: boolean) => void;
}) {
  return (
    <>
      <Stepper
        label="Andamento"
        value={bpm}
        min={40}
        max={120}
        step={10}
        format={(v) => `${v} bpm`}
        onChange={onBpm}
      />
      {onMetronome && (
        <Field label="Metrônomo">
          <Button on={metronome} onClick={() => onMetronome(!metronome)} aria-label="Metrônomo">
            <MetronomeIcon />
            {metronome ? "Ligado" : "Desligado"}
          </Button>
        </Field>
      )}
    </>
  );
}

/** a barra de ação: tocar (espaço) e revelar/próximo (→) */
export function ActionBar({
  playing,
  onPlay,
  onStop,
  playLabel = "Tocar",
  revealed,
  onReveal,
  onNext,
  nextLabel = "Próximo",
  children,
}: {
  playing: boolean;
  onPlay: () => void;
  onStop: () => void;
  playLabel?: string;
  revealed?: boolean;
  onReveal?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  children?: ReactNode;
}) {
  const big = "min-h-[52px] rounded-[12px] px-5 !text-[18px] [&_svg]:!size-5";
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <Button
        primary
        className={`${big} min-w-[170px]`}
        onClick={playing ? onStop : onPlay}
        data-testid="ear-play"
      >
        {playing ? <PauseIcon /> : <PlayIcon />}
        <SwapLabel on={playing} onLabel="Parar" offLabel={playLabel} />
      </Button>
      {children}
      {onReveal && onNext ? (
        // um só botão que vira "Próximo" ao revelar, com a largura do maior rótulo
        <Button
          className={big}
          onClick={revealed ? onNext : onReveal}
          data-testid={revealed ? "ear-next" : "ear-reveal"}
        >
          <SwapLabel on={!!revealed} onLabel={`${nextLabel} →`} offLabel="Revelar" />
        </Button>
      ) : onReveal ? (
        !revealed && (
          <Button className={big} onClick={onReveal} data-testid="ear-reveal">
            Revelar
          </Button>
        )
      ) : (
        onNext && (
          <Button className={big} onClick={onNext} data-testid="ear-next">
            {nextLabel} →
          </Button>
        )
      )}
      <span className="ml-auto hidden text-[13px] text-muted lg:block">
        Teclado: <kbd className="font-semibold">espaço</kbd> {playing ? "para" : "toca"}
        {(onReveal || onNext) && (
          <>
            {" "}
            · <kbd className="font-semibold">→</kbd> {onReveal ? "revela e passa" : nextLabel.toLowerCase()}
          </>
        )}
      </span>
    </div>
  );
}

/** a resposta grande, escondida até revelar */
export function Answer({
  revealed,
  children,
  hint = "?",
}: {
  revealed: boolean;
  children: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <div
      className={`${sheet} grid min-h-[160px] place-items-center px-6 py-6 text-center`}
      data-testid="ear-answer"
      aria-live="polite"
    >
      {revealed ? (
        children
      ) : (
        <span className="font-display text-[72px] leading-none text-[#c9bfa9]">{hint}</span>
      )}
    </div>
  );
}
