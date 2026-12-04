import { test } from "@playwright/test";
import { openPlayer } from "./helpers";
import quartet from "../public/arranjos/quarteto/index.json" with { type: "json" };

/** capturas para revisão visual: npm run shots → .shots/*.png */
const pages: {
  name: string;
  path: string;
  loaded: boolean;
  mine?: string;
  open?: string;
  desktopOnly?: boolean;
  /** outras chaves do localStorage (sem o "stabat.") */
  store?: Record<string, unknown>;
}[] = [
  { name: "home", path: "/", loaded: false },
  { name: "home-seletor", path: "/", loaded: false, mine: "trompete-sib-1", open: "#mypart" },
  { name: "arranjo", path: "/apt", loaded: true },
  { name: "arranjo-minha-parte", path: "/apt", loaded: true, mine: "trompete-sib-1" },
  {
    name: "arranjo-imprimir",
    path: "/apt",
    loaded: true,
    open: "[data-testid=print-open]",
    desktopOnly: true,
  },
  { name: "parte", path: "/apt/trompete-sib-1", loaded: true },
  { name: "parte-seletor", path: "/apt/trompete-sib-1", loaded: true, open: "#switch" },
  { name: "calendario", path: "/calendario", loaded: false },
  { name: "afinador", path: "/afinador", loaded: false },
  { name: "afinador-rodada", path: "/afinador", loaded: false, open: "text=Rodada da banda" },
  { name: "estudos", path: "/estudos", loaded: false },
  { name: "estudos-seletor", path: "/estudos", loaded: false, open: "#study-instrument" },
  { name: "licao", path: "/estudos/escalas-maiores?escala=fa-maior", loaded: false, mine: "sax-alto-mib-1" },
  { name: "cromatica", path: "/estudos/escala-cromatica", loaded: false, mine: "clarinete-sib-1" },
  { name: "percepcao", path: "/dinamicas/percepcao-em-grupo", loaded: false },
  {
    name: "percepcao-eco",
    path: "/dinamicas/percepcao-em-grupo?atividade=eco",
    loaded: false,
    open: "[data-testid=ear-reveal]",
  },
  { name: "percepcao-acorde", path: "/dinamicas/percepcao-em-grupo?atividade=acorde", loaded: false },
  {
    name: "percepcao-intervalos",
    path: "/dinamicas/percepcao-em-grupo?atividade=intervalos",
    loaded: false,
    open: "[data-testid=ear-reveal]",
  },
  {
    name: "percepcao-ritmo",
    path: "/dinamicas/percepcao-em-grupo?atividade=ritmo",
    loaded: false,
    open: "[data-testid=ear-reveal]",
  },
  { name: "dinamicas", path: "/dinamicas", loaded: false },
  {
    name: "naipes",
    path: "/dinamicas/ensaio-de-naipes",
    loaded: false,
    store: { "dinamicas.naipe": "trompete" },
  },
  {
    name: "naipes-articulacoes",
    path: "/dinamicas/ensaio-de-naipes?atividade=articulacoes",
    loaded: false,
    store: { "dinamicas.naipe": "trombone" },
  },
  {
    name: "naipes-dois-compassos",
    path: "/dinamicas/ensaio-de-naipes?atividade=dois-compassos",
    loaded: false,
    store: { "dinamicas.naipe": "sax-alto" },
  },
  {
    name: "naipes-glissando",
    path: "/dinamicas/ensaio-de-naipes?atividade=glissando",
    loaded: false,
    store: { "dinamicas.naipe": "trombone" },
  },
  {
    name: "naipes-apogiaturas",
    path: "/dinamicas/ensaio-de-naipes?atividade=apogiaturas",
    loaded: false,
    store: { "dinamicas.naipe": "clarinete" },
  },
  {
    name: "naipes-harmonicos",
    path: "/dinamicas/ensaio-de-naipes?atividade=harmonicos",
    loaded: false,
    store: { "dinamicas.naipe": "trompete" },
  },
  {
    name: "naipes-sincope",
    path: "/dinamicas/ensaio-de-naipes?atividade=sincope",
    loaded: false,
    store: { "dinamicas.naipe": "sax-alto" },
  },
  {
    name: "naipes-pergunta-resposta",
    path: "/dinamicas/ensaio-de-naipes?atividade=pergunta-resposta",
    loaded: false,
    store: { "dinamicas.naipe": "bombardino" },
  },
  {
    name: "naipes-trinado",
    path: "/dinamicas/ensaio-de-naipes?atividade=trinado",
    loaded: false,
    store: { "dinamicas.naipe": "clarinete" },
  },
  {
    name: "naipes-tremolo",
    path: "/dinamicas/ensaio-de-naipes?atividade=tremolo",
    loaded: false,
    store: { "dinamicas.naipe": "sax-alto" },
  },
  {
    name: "naipes-vibrato",
    path: "/dinamicas/ensaio-de-naipes?atividade=vibrato",
    loaded: false,
    store: { "dinamicas.naipe": "trompete" },
  },
  {
    name: "naipes-dinamicas",
    path: "/dinamicas/ensaio-de-naipes?atividade=dinamicas",
    loaded: false,
    store: { "dinamicas.naipe": "tuba" },
  },
  {
    name: "naipes-cromatica",
    path: "/dinamicas/ensaio-de-naipes?atividade=cromatica",
    loaded: false,
    store: { "dinamicas.naipe": "trompete" },
  },
  { name: "quarteto", path: "/quarteto", loaded: false },
  { name: "menu", path: "/jogos/que-nota", loaded: false, open: "[aria-label=Menu]" },
  { name: "jogo-inicio", path: "/jogos/que-nota", loaded: false },
  { name: "jogo", path: "/jogos/que-nota", loaded: false, open: "text=Começar" },
  { name: "jogo-clave-seletor", path: "/jogos/que-nota", loaded: false, open: "#game-clef" },
  {
    name: "jogo-clave-fa",
    path: "/jogos/que-nota",
    loaded: false,
    open: "text=Começar",
    store: { "games.queNotaClef": "bass" },
  },
  { name: "jogos", path: "/jogos", loaded: false },
  { name: "ritmo-inicio", path: "/jogos/ritmo", loaded: false },
  { name: "ritmo", path: "/jogos/ritmo", loaded: false, open: "text=Começar" },
];
/** o que esperar antes da captura, nas páginas sem partitura */
const ready = (path: string) =>
  path === "/calendario"
    ? "evento"
    : path === "/afinador"
      ? "tuner"
      : path === "/estudos" || path === "/dinamicas"
        ? "lesson-card"
        : path.startsWith("/dinamicas/")
          ? "ear-title"
          : path.startsWith("/estudos/")
            ? "study-sheet"
            : path === "/jogos"
              ? "game-card"
              : path.startsWith("/jogos")
                ? "game-stage"
                : path === "/quarteto" && !quartet.length
                  ? "empty-repertoire"
                  : "arrangement-card";
const sizes = [
  { name: "desktop", width: 1366, height: 900 },
  { name: "celular", width: 390, height: 844 },
];

for (const s of sizes)
  for (const p of pages.filter((p) => !(p.desktopOnly && s.name === "celular")))
    test(`${p.name} ${s.name}`, async ({ page }) => {
      await page.setViewportSize({ width: s.width, height: s.height });
      if (p.mine)
        await page.addInitScript(
          (id) => localStorage.setItem("stabat.myPart", JSON.stringify({ id, name: id })),
          p.mine,
        );
      if (p.store)
        await page.addInitScript((store) => {
          for (const [k, v] of Object.entries(store)) localStorage.setItem(`stabat.${k}`, JSON.stringify(v));
        }, p.store);
      if (p.loaded) await openPlayer(page, p.path);
      else {
        await page.goto(p.path);
        await page.getByTestId(ready(p.path)).first().waitFor();
      }
      if (p.open) await page.locator(p.open).click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `.shots/${p.name}-${s.name}.png` });
    });
