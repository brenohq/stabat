import { useSearchParams } from "react-router";
import type { ShellStation } from "../components/group/GroupLessonShell";

/** a atividade da vez (?atividade=<id>; sem ela, a primeira) e como trocar */
export function useStationParam<T extends ShellStation>(stations: T[]) {
  const [params, setParams] = useSearchParams();
  const station = stations.find((s) => s.id === params.get("atividade")) ?? stations[0]!;
  const go = (s: T) => setParams(s === stations[0] ? {} : { atividade: s.id }, { replace: true });
  return [station, go] as const;
}
