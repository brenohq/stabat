import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { CheckIcon, ChevronDownIcon, PersonIcon } from "./icons";

export interface PickerOption {
  id: string;
  name: string;
  /** segunda linha no botão (ex.: a família) */
  sub?: string;
  /** nome curto no botão, no celular (com `compactOnMobile`) */
  short?: string;
  /** desenho da opção, no tamanho pedido */
  icon: (className: string) => ReactNode;
  /** fundo do quadrado no botão (cor cheia) */
  iconClass: string;
  /** fundo do quadrado na lista (cor suave) */
  softClass: string;
}

export interface PickerGroup {
  key: string;
  /** título do grupo na lista; sem título, as opções aparecem direto */
  label?: string;
  /** classe da marquinha ao lado do título */
  swatch?: string;
  options: PickerOption[];
}

interface Props {
  /** id do botão (os testes usam) */
  id: string;
  /** nome acessível e título do painel no celular */
  label: string;
  groups: PickerGroup[];
  value: string | null;
  onChange: (id: string | null) => void;
  placeholder?: string;
  /** oferece "Limpar escolha" quando há valor */
  clearable?: boolean;
  /** no celular, o botão mostra só o nome (o curto, se houver; sem a segunda linha), para caber ao lado de outro campo */
  compactOnMobile?: boolean;
  className?: string;
}

/** id "" = a opção "Limpar escolha" */
const CLEAR = "";

/**
 * Seletor com o visual do seletor de parte: botão com a opção escolhida e lista (agrupada ou não).
 * No computador abre logo abaixo; no celular sobe do rodapé. Teclado: setas, Home/End,
 * Enter, Esc e digitar a inicial (listbox do ARIA com aria-activedescendant).
 */
export function OptionPicker({
  id,
  label,
  groups,
  value,
  onChange,
  placeholder = "Escolher",
  clearable,
  compactOnMobile,
  className = "",
}: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string>(CLEAR);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const uid = useId();

  const options = useMemo(() => groups.flatMap((g) => g.options), [groups]);
  const selected = options.find((p) => p.id === value) ?? null;
  // ordem de navegação pelo teclado: a mesma da tela
  const nav = useMemo(() => {
    const ids = options.map((p) => p.id);
    return clearable && selected ? [...ids, CLEAR] : ids;
  }, [options, clearable, selected]);
  const optId = (pid: string) => `${uid}-opt-${pid || "limpar"}`;

  const show = () => {
    setActive(selected?.id ?? nav[0] ?? CLEAR);
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const pick = (pid: string) => {
    close();
    if (pid !== (value ?? CLEAR)) onChange(pid || null);
  };

  useEffect(() => {
    if (!open) return;
    list.current?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  useEffect(() => {
    if (open)
      document.getElementById(`${uid}-opt-${active || "limpar"}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, uid]);

  const onListKey = (e: KeyboardEvent) => {
    const i = nav.indexOf(active);
    const go = (j: number) => setActive(nav[Math.max(0, Math.min(nav.length - 1, j))] ?? CLEAR);
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(nav.length - 1);
    else if (e.key === "Enter" || e.key === " ") pick(active);
    else if (e.key === "Escape") close();
    else if (e.key === "Tab") return setOpen(false);
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // digitar "tu" vai até a primeira Tuba
      const now = e.timeStamp;
      const t = typed.current;
      t.text = (now - t.at > 700 ? "" : t.text) + e.key.toLowerCase();
      t.at = now;
      const hit = options.find((p) => p.name.toLowerCase().startsWith(t.text));
      if (hit) setActive(hit.id);
    } else return;
    e.preventDefault();
  };

  return (
    <div ref={root} className={`relative ${className}`}>
      <button
        ref={trigger}
        id={id}
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        data-value={value ?? ""}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            show();
          }
        }}
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-[12px] border border-line bg-surface py-1.5 pr-2.5 pl-1.5 text-left transition hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent aria-expanded:border-accent aria-expanded:ring-3 aria-expanded:ring-accent-soft"
      >
        <span
          className={`grid size-9 flex-none place-items-center rounded-[9px] ${
            selected ? `${selected.iconClass} text-white` : "bg-accent-soft text-accent"
          }`}
          aria-hidden
        >
          {selected ? selected.icon("size-[22px]") : <PersonIcon className="size-[18px]" />}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          {selected ? (
            <>
              {compactOnMobile && selected.short ? (
                <>
                  <span className="block truncate font-semibold sm:hidden">{selected.short}</span>
                  <span className="hidden truncate font-semibold sm:block">{selected.name}</span>
                </>
              ) : (
                <span className="block truncate font-semibold">{selected.name}</span>
              )}
              {selected.sub && (
                <span
                  className={`${compactOnMobile ? "hidden sm:block" : "block"} truncate text-xs text-muted`}
                >
                  {selected.sub}
                </span>
              )}
            </>
          ) : (
            <span className="block text-muted">{placeholder}</span>
          )}
        </span>
        <ChevronDownIcon
          className={`size-4 flex-none text-muted transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <>
          {/* no celular: fundo escuro; tocar fora fecha */}
          <div
            className="fixed inset-0 z-40 bg-black/35 sm:hidden"
            aria-hidden
            onClick={() => setOpen(false)}
          />
          <div className="fixed inset-x-0 bottom-0 z-50 flex max-h-[75vh] animate-[sheet-in_.18s_ease-out] flex-col overflow-hidden rounded-t-[18px] border border-line bg-surface pb-[env(safe-area-inset-bottom,0px)] shadow-card motion-reduce:animate-none sm:absolute sm:inset-x-auto sm:right-0 sm:bottom-auto sm:mt-2 sm:max-h-[min(440px,65vh)] sm:w-[300px] sm:animate-[pop-in_.12s_ease-out] sm:rounded-[14px] sm:pb-0">
            <div className="flex flex-none flex-col items-center border-b border-line px-4 pt-2 pb-3 sm:hidden">
              <span className="mb-2.5 h-1 w-10 rounded-full bg-line" aria-hidden />
              <b className="font-display text-lg">{label}</b>
            </div>
            <div
              ref={list}
              role="listbox"
              tabIndex={-1}
              aria-label={label}
              aria-activedescendant={optId(active)}
              onKeyDown={onListKey}
              className="overflow-y-auto overscroll-contain p-1.5 outline-none"
            >
              {groups.map((g) => (
                <div
                  key={g.key}
                  role="group"
                  aria-labelledby={g.label ? `${uid}-${g.key}` : undefined}
                  aria-label={g.label ? undefined : label}
                  className="not-first:mt-1.5"
                >
                  {g.label && (
                    <div
                      id={`${uid}-${g.key}`}
                      className="flex items-center gap-2 px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-muted uppercase"
                    >
                      {g.swatch && <i className={`size-2 rounded-[2px] ${g.swatch}`} />}
                      {g.label}
                    </div>
                  )}
                  {g.options.map((p) => {
                    const sel = p.id === value;
                    return (
                      <div
                        key={p.id}
                        id={optId(p.id)}
                        role="option"
                        aria-selected={sel}
                        data-option={p.id}
                        onClick={() => pick(p.id)}
                        onPointerMove={() => setActive(p.id)}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-[9px] px-2 py-2 text-[15px] sm:py-1.5 sm:text-sm ${
                          active === p.id ? "bg-accent-soft" : ""
                        } ${sel ? "font-semibold" : ""}`}
                      >
                        <span
                          className={`grid size-7 flex-none place-items-center rounded-[8px] ${p.softClass}`}
                          aria-hidden
                        >
                          {p.icon("size-[18px]")}
                        </span>
                        <span className="flex-1 leading-tight">
                          {p.name}
                          {!g.label && p.sub && (
                            <span className="block text-xs font-normal text-muted">{p.sub}</span>
                          )}
                        </span>
                        {sel && <CheckIcon className="size-4 text-accent" />}
                      </div>
                    );
                  })}
                </div>
              ))}
              {clearable && selected && (
                <div
                  id={optId(CLEAR)}
                  role="option"
                  aria-selected={false}
                  onClick={() => pick(CLEAR)}
                  onPointerMove={() => setActive(CLEAR)}
                  className={`mt-1.5 cursor-pointer rounded-[9px] border-t border-line px-2.5 py-2.5 text-sm text-muted sm:py-2 ${
                    active === CLEAR ? "bg-accent-soft" : ""
                  }`}
                >
                  Limpar escolha
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
