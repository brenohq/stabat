import type { ReactNode } from "react";
import { Link } from "react-router";
import { TopBar } from "../TopBar";
import { Button, Card } from "../ui";
import { BackIcon } from "../icons";
import { usePageView } from "../../hooks/usePageView";
import type { GroupLesson } from "../../lib/studies/lessons";

export interface ShellStation {
  id: string;
  title: string;
  summary: string;
  howTo: string;
}

/**
 * O que as lições das Dinâmicas em Grupo têm em comum, feito para uma TV com caixa de som: topo azul
 * com "Tela cheia", as atividades numeradas, o título e o "como conduzir" da atividade da vez, e
 * anterior/próxima no rodapé.
 */
export function GroupLessonShell<T extends ShellStation>({
  lesson,
  stations,
  station,
  onStation,
  toolbar,
  children,
}: {
  lesson: GroupLesson;
  stations: T[];
  station: T;
  onStation: (s: T) => void;
  /** acima das atividades (ex.: o naipe) */
  toolbar?: ReactNode;
  children: ReactNode;
}) {
  usePageView(`stabat · ${lesson.title}`);
  const index = stations.indexOf(station);
  const prev = stations[index - 1];
  const next = stations[index + 1];
  const fullscreen = () =>
    document.fullscreenElement
      ? void document.exitFullscreen()
      : void document.documentElement.requestFullscreen?.().catch(() => {});

  return (
    <>
      <TopBar
        crumbs={
          <>
            <Link to="/dinamicas">Dinâmicas em Grupo</Link> › {lesson.title}
          </>
        }
      />
      <div className="bg-navy px-4 pt-3 pb-[58px] text-[#f3eee4]">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-end gap-4 px-4">
          <div className="min-w-0 flex-1">
            <Link
              to="/dinamicas"
              className="mb-2 inline-flex items-center gap-1 text-[13px] no-underline opacity-75 hover:opacity-100 sm:hidden"
            >
              <BackIcon className="size-3.5" /> Dinâmicas em Grupo
            </Link>
            <h1 className="text-[clamp(24px,4vw,32px)]">{lesson.title}</h1>
            <p className="mt-1 max-w-[760px] text-[15px] opacity-75">{lesson.summary}</p>
          </div>
          <button
            type="button"
            onClick={fullscreen}
            className="hidden rounded-[10px] border border-[rgb(243_238_228/.35)] px-3 py-1.5 text-sm hover:border-[#f3eee4] lg:block"
          >
            Tela cheia
          </button>
        </div>
      </div>
      <main className="mx-auto -mt-12 mb-16 max-w-[1400px] px-4">
        <Card className="flex flex-col gap-4 p-4 sm:px-6 sm:py-5">
          {toolbar}
          <nav aria-label="Atividades">
            <ol className="flex flex-wrap gap-1.5">
              {stations.map((s, i) => (
                <li key={s.id}>
                  <Button
                    on={s === station}
                    aria-current={s === station ? "step" : undefined}
                    onClick={() => onStation(s)}
                    className="!text-[14px]"
                    data-testid="ear-station"
                    data-station={s.id}
                  >
                    <span className="tabular-nums opacity-60">{i + 1}</span> {s.title}
                  </Button>
                </li>
              ))}
            </ol>
          </nav>
          <header className="flex flex-col gap-1 border-t border-line pt-3">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <h2 className="text-[clamp(26px,3vw,38px)] leading-tight" data-testid="ear-title">
                <span className="text-muted tabular-nums">{index + 1}.</span> {station.title}
              </h2>
              <p className="text-[clamp(16px,1.5vw,19px)]">{station.summary}</p>
            </div>
            <p className="max-w-[1000px] text-[14px] text-muted">
              <strong className="font-semibold text-ink">Como conduzir:</strong> {station.howTo}
            </p>
          </header>
          <div key={station.id}>{children}</div>
          <footer className="flex flex-wrap justify-between gap-2 border-t border-line pt-4">
            {prev ? (
              <Button onClick={() => onStation(prev)}>
                <BackIcon /> {prev.title}
              </Button>
            ) : (
              <span />
            )}
            {next && (
              <Button onClick={() => onStation(next)} data-testid="ear-next-station">
                {next.title} <BackIcon className="rotate-180" />
              </Button>
            )}
          </footer>
        </Card>
      </main>
    </>
  );
}
