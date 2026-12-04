/** Ordem dos cartões do repertório (home e /quarteto). */

export type SortOrder = "newest" | "alpha";

/** `short`: o nome no botão, no celular */
export const SORT_ORDERS: { id: SortOrder; label: string; short: string; detail: string }[] = [
  { id: "newest", label: "Novos primeiro", short: "Novos", detail: "Últimos publicados no topo" },
  { id: "alpha", label: "Ordem alfabética", short: "A–Z", detail: "Pelo nome, de A a Z" },
];

export function isSortOrder(v: unknown): v is SortOrder {
  return v === "newest" || v === "alpha";
}

const byTitle = (a: { title: string }, b: { title: string }) =>
  a.title.localeCompare(b.title, "pt-BR", { sensitivity: "base", numeric: true });

/** "newest": primeira publicação mais recente antes (sem data vai para o fim; empate = alfabética);
 *  "alpha": pelo título, sem diferenciar acento nem maiúscula. Não mexe na lista recebida. */
export function sortArrangements<T extends { title: string; published?: string }>(
  list: readonly T[],
  order: SortOrder,
): T[] {
  const out = [...list];
  if (order === "alpha") return out.sort(byTitle);
  return out.sort((a, b) => {
    const pa = a.published ?? "";
    const pb = b.published ?? "";
    // "AAAA-MM-DD" ordena como texto
    return pa === pb ? byTitle(a, b) : pa < pb ? 1 : -1;
  });
}
