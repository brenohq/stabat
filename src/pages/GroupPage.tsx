import { Link, Navigate, useLocation, useParams } from "react-router";
import { TopBar } from "../components/TopBar";
import { ArrowIcon } from "../components/icons";
import { usePageView } from "../hooks/usePageView";
import { NOTE_COLORS } from "../lib/games/notes";
import { STATIONS as EAR_STATIONS } from "../lib/studies/ear/stations";
import { GROUP_LESSONS, groupLessonById, type GroupLesson } from "../lib/studies/lessons";
import { STATIONS as SECTIONAL_STATIONS } from "../lib/studies/sectional/stations";
import { EarLessonView } from "./EarLessonPage";
import { NotFound } from "./NotFound";
import { SectionalLessonView } from "./SectionalLessonPage";

const y = (step: number) => 66 - step * 4.5;

/** fundo com as cinco linhas, igual em todas as capas */
function CoverFrame({
  id,
  from,
  to,
  children,
}: {
  id: string;
  from: string;
  to: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative h-28 overflow-hidden">
      <svg
        viewBox="0 0 400 112"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden
        className="absolute inset-0 size-full"
      >
        <defs>
          <linearGradient id={`group-${id}`} x1="0" x2="1">
            <stop offset="0" stopColor={from} />
            <stop offset="1" stopColor={to} />
          </linearGradient>
        </defs>
        <rect width="400" height="112" fill={`url(#group-${id})`} />
        {[0, 2, 4, 6, 8].map((s) => (
          <line key={s} x1="0" x2="400" y1={y(s)} y2={y(s)} stroke="rgb(255 255 255 / .22)" />
        ))}
        {children}
      </svg>
    </div>
  );
}

/** percepção: o mesmo som escrito de três jeitos (Dó, Sol e Si♭), nas cores das notas, e o som saindo */
function EarCover({ id }: { id: string }) {
  const heads: [x: number, step: number, letter: number][] = [
    [150, -2, 0],
    [200, 2, 4],
    [250, 4, 6],
  ];
  return (
    <CoverFrame id={id} from="hsl(15 50% 40%)" to="hsl(330 40% 28%)">
      {heads.map(([x, step, letter]) => (
        <g key={x}>
          {step <= -2 && (
            <line x1={x - 11} x2={x + 11} y1={y(-2)} y2={y(-2)} stroke="rgb(255 255 255 / .6)" />
          )}
          <ellipse
            cx={x}
            cy={y(step)}
            rx={7.5}
            ry={5.2}
            fill={NOTE_COLORS[letter]}
            stroke="white"
            strokeWidth="1.2"
          />
        </g>
      ))}
      {[300, 318, 336].map((x, i) => (
        <path
          key={x}
          d={`M${x} ${40 - i * 6} q 10 ${20 + i * 6} 0 ${40 + i * 12}`}
          fill="none"
          stroke="rgb(255 255 255 / .5)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      ))}
    </CoverFrame>
  );
}

/** naipes: a mesma frase em uníssono (várias cabeças juntas), com acento, staccato e um crescendo */
function SectionalCover({ id }: { id: string }) {
  const notes: [x: number, step: number][] = [
    [140, 2],
    [180, 3],
    [220, 4],
    [260, 6],
  ];
  return (
    <CoverFrame id={id} from="hsl(200 45% 34%)" to="hsl(160 40% 24%)">
      {notes.map(([x, step], i) => (
        <g key={x}>
          {[-3, 0, 3].map((dx) => (
            <ellipse
              key={dx}
              cx={x + dx}
              cy={y(step) + dx * 0.4}
              rx={6.4}
              ry={4.6}
              transform={`rotate(-20 ${x + dx} ${y(step)})`}
              fill="rgb(255 255 255 / .85)"
              opacity={dx ? 0.45 : 1}
            />
          ))}
          <line
            x1={x + 6}
            x2={x + 6}
            y1={y(step)}
            y2={y(step) - 30}
            stroke="rgb(255 255 255 / .85)"
            strokeWidth="1.6"
          />
          {i % 2 ? (
            <circle cx={x} cy={y(step) + 12} r={2} fill="rgb(255 255 255 / .85)" />
          ) : (
            <path
              d={`M${x - 6} ${y(step) + 9} L${x + 6} ${y(step) + 13} L${x - 6} ${y(step) + 17}`}
              fill="none"
              stroke="rgb(255 255 255 / .85)"
              strokeWidth="1.6"
            />
          )}
        </g>
      ))}
      <path d="M300 92 L360 86 M300 92 L360 98" stroke="rgb(255 255 255 / .6)" strokeWidth="2" fill="none" />
    </CoverFrame>
  );
}

const countOf = (l: GroupLesson) =>
  l.kind === "ear"
    ? `${EAR_STATIONS.length} atividades · em grupo`
    : `${SECTIONAL_STATIONS.length} exercícios · por naipe`;

/**
 * /dinamicas: as atividades para os encontros presenciais da banda. Escondida: nenhum menu leva até
 * aqui (só pelo endereço), e o vercel.json manda os robôs não indexarem.
 */
export function GroupPage() {
  usePageView("stabat · Dinâmicas em Grupo");
  return (
    <>
      <TopBar />
      <div className="bg-navy px-4 pt-6 pb-[70px] text-[#f3eee4]">
        <div className="mx-auto max-w-[1200px] px-4">
          <h1 className="text-[clamp(26px,5vw,38px)]">Dinâmicas em Grupo</h1>
          <p className="mt-2 max-w-[560px] opacity-75">
            Atividades para os encontros da banda, feitas para abrir numa TV com caixa de som.
          </p>
        </div>
      </div>
      <main className="mx-auto -mt-12 mb-16 max-w-[1200px] px-4">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4">
          {GROUP_LESSONS.map((l) => (
            <article
              key={l.id}
              data-testid="lesson-card"
              className="relative flex flex-col overflow-hidden rounded-[14px] border border-line bg-surface shadow-card transition hover:-translate-y-0.5 hover:border-accent focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent"
            >
              {l.kind === "ear" ? <EarCover id={l.id} /> : <SectionalCover id={l.id} />}
              <div className="flex flex-1 flex-col gap-2 px-4 pt-3 pb-4">
                <h2 className="text-[22px] leading-tight">
                  <Link
                    to={`/dinamicas/${l.id}`}
                    className="no-underline outline-none after:absolute after:inset-0 after:z-[1]"
                  >
                    {l.title}
                  </Link>
                </h2>
                <p className="text-[14px] text-muted">{l.summary}</p>
                <div className="mt-auto flex items-center justify-between pt-1 text-[13px]">
                  <span className="text-muted">{countOf(l)}</span>
                  <span className="flex items-center gap-1 font-semibold text-accent">
                    Começar <ArrowIcon className="size-3.5" />
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </main>
    </>
  );
}

/** /dinamicas/:licaoId */
export function GroupLessonPage() {
  const { licaoId } = useParams();
  const lesson = groupLessonById(licaoId);
  if (!lesson) return <NotFound />;
  return lesson.kind === "ear" ? (
    <EarLessonView key={lesson.id} lesson={lesson} />
  ) : (
    <SectionalLessonView key={lesson.id} lesson={lesson} />
  );
}

/** endereço antigo (/estudos/percepcao-em-grupo): leva para a lição nas Dinâmicas em Grupo */
export function MovedGroupLesson({ id }: { id: string }) {
  const { search } = useLocation();
  return <Navigate to={`/dinamicas/${id}${search}`} replace />;
}
