import { describe, expect, it } from "vitest";
import { sortArrangements } from "./sorting";

const list = [
  { title: "Maria Maria", published: "2026-11-20" },
  { title: "Abba Gold", published: "2026-11-19" },
  { title: "Ária antiga" },
  { title: "Chuva de Arroz", published: "2026-12-01" },
  { title: "anima Christi", published: "2026-11-20" },
];
const titles = (l: { title: string }[]) => l.map((a) => a.title);

describe("sortArrangements", () => {
  it("novos primeiro: data da 1ª publicação, empate pelo título, sem data no fim", () => {
    expect(titles(sortArrangements(list, "newest"))).toEqual([
      "Chuva de Arroz",
      "anima Christi",
      "Maria Maria",
      "Abba Gold",
      "Ária antiga",
    ]);
  });

  it("ordem alfabética sem diferenciar acento nem maiúscula", () => {
    expect(titles(sortArrangements(list, "alpha"))).toEqual([
      "Abba Gold",
      "anima Christi",
      "Ária antiga",
      "Chuva de Arroz",
      "Maria Maria",
    ]);
  });

  it("não mexe na lista recebida", () => {
    const copy = [...list];
    sortArrangements(list, "alpha");
    expect(list).toEqual(copy);
  });
});
