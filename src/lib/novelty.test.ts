import { describe, expect, it } from "vitest";
import { isNew } from "./novelty";

// 28/11/2026, 10h em Brasília
const now = new Date("2026-11-28T10:00:00-03:00");

describe("isNew", () => {
  it("novo do dia da publicação até 7 dias depois", () => {
    expect(isNew("2026-11-28", now)).toBe(true);
    expect(isNew("2026-11-21", now)).toBe(true);
    expect(isNew("2026-11-20", now)).toBe(false);
  });

  it("conta o dia de calendário em Brasília, não em UTC", () => {
    // 27/11 às 23h em Brasília já é 28/11 em UTC
    const late = new Date("2026-11-27T23:00:00-03:00");
    expect(isNew("2026-11-20", late)).toBe(true);
    expect(isNew("2026-11-19", late)).toBe(false);
  });

  it("sem data (arranjos antigos) ou data inválida/futura não é novo", () => {
    expect(isNew(undefined, now)).toBe(false);
    expect(isNew("ontem", now)).toBe(false);
    expect(isNew("2026-12-01", now)).toBe(false);
  });
});
