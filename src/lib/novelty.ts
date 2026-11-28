/** Selo "novo" dos cartões da home: arranjo publicado pela primeira vez há 7 dias ou menos. */

/** quantos dias um arranjo recém-publicado fica marcado como novo */
export const NEW_DAYS = 7;

/** dia de calendário em Brasília, à meia-noite UTC (en-CA formata como "2026-11-20") */
function brasiliaDay(d: Date): number {
  return Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d));
}

/** `published` = "AAAA-MM-DD" (Brasília) da primeira publicação; sem data, não é novo */
export function isNew(published: string | undefined, now: Date, days = NEW_DAYS): boolean {
  if (!published) return false;
  const start = Date.parse(published);
  if (Number.isNaN(start)) return false;
  const age = Math.round((brasiliaDay(now) - start) / 86_400_000);
  return age >= 0 && age <= days;
}
