import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { drone } from "../audio/sfx";

/** sons contínuos com nome (bordão, notas do acorde): cada um liga, desliga ou muda de altura */
export function useDrones() {
  const stops = useRef(new Map<string, { freq: number; stop: () => void }>());
  const [on, setOn] = useState<Record<string, number>>({});

  const set = useCallback((id: string, freq: number | null) => {
    const cur = stops.current.get(id);
    if (cur && cur.freq === freq) return;
    cur?.stop();
    stops.current.delete(id);
    if (freq !== null) stops.current.set(id, { freq, stop: drone(freq) });
    setOn(Object.fromEntries([...stops.current].map(([k, v]) => [k, v.freq])));
  }, []);

  const stopAll = useCallback(() => {
    stops.current.forEach((d) => d.stop());
    stops.current.clear();
    setOn({});
  }, []);

  useEffect(() => stopAll, [stopAll]);

  return useMemo(() => ({ on, set, stopAll, isOn: (id: string) => id in on }), [on, set, stopAll]);
}

export type Drones = ReturnType<typeof useDrones>;
