import { useCallback, useEffect, useRef, useState } from "react";
import { exposeDebug } from "../debug";

/**
 * Atalhos para conduzir da TV (teclado sem fio ou passador de slides): espaço toca;
 * → e PageDown revelam e, já revelado, passam ao próximo.
 */
export function useStationKeys(actions: { play?: () => void; advance?: () => void }) {
  const ref = useRef(actions);
  useEffect(() => {
    ref.current = actions;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if ((e.target as HTMLElement).closest("select, input, textarea, [role=listbox], [role=dialog]")) return;
      const act =
        e.key === " "
          ? ref.current.play
          : e.key === "ArrowRight" || e.key === "PageDown"
            ? ref.current.advance
            : undefined;
      if (!act) return;
      e.preventDefault();
      act();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

/** o estado da atividade para os testes (window.__stabat.ear.state()) */
export function useEarDebug(station: string, state: () => Record<string, unknown>) {
  useEffect(() => {
    exposeDebug("ear", { state: () => ({ station, ...state() }) });
    return () => exposeDebug("ear", null);
  });
}

/**
 * Legendas com hora marcada durante uma sequência ("Ouçam", "Vez de vocês!"): `run` agenda a
 * lista (segundos desde agora; null apaga), `clear` cancela.
 */
export function useCaptions() {
  const [caption, setCaption] = useState<string | null>(null);
  const timers = useRef<number[]>([]);
  const clear = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    setCaption(null);
  }, []);
  const run = useCallback(
    (list: [at: number, text: string | null][]) => {
      clear();
      timers.current = list.map(([at, text]) => window.setTimeout(() => setCaption(text), at * 1000));
    },
    [clear],
  );
  useEffect(() => clear, [clear]);
  return { caption, run, clear };
}
