import { expect, test, type Page } from "@playwright/test";

const URL = "/dinamicas/percepcao-em-grupo";

const state = (page: Page): Promise<Record<string, any>> =>
  page.evaluate(() => (window as any).__stabat.ear.state());

/** os nomes escritos de um grupo (sib, mib, do) no quadro */
const names = (page: Page, group: string) =>
  page.locator(`[data-testid=written-group][data-group=${group}] [data-testid=written-name]`);

/** Si♭ de concerto → [Si♭, Mi♭, Dó] escritos (graus da escala de Si♭ maior até a 5ª) */
const WRITTEN: Record<string, [string, string, string]> = {
  Bb: ["Dó", "Sol", "Si♭"],
  C: ["Ré", "Lá", "Dó"],
  D: ["Mi", "Si", "Ré"],
  Eb: ["Fá", "Dó", "Mi♭"],
  F: ["Sol", "Ré", "Fá"],
};
const pitchClass = (id: string) => id.replace(/\d+$/, "");

async function open(page: Page, station?: string) {
  await page.goto(station ? `${URL}?atividade=${station}` : URL);
  await expect(page.getByTestId("ear-title")).toBeVisible();
}

test.describe("percepção em grupo", () => {
  test("o cartão das Dinâmicas em Grupo abre a lição; as atividades trocam pelo menu e pelo rodapé", async ({
    page,
  }) => {
    await page.goto("/dinamicas");
    await page.getByRole("link", { name: "Percepção em Grupo" }).click();
    await expect(page).toHaveURL(new RegExp(`${URL}$`));
    await expect(page.getByTestId("ear-title")).toContainText("Bordão e batimento");
    await expect(page.getByTestId("ear-station")).toHaveCount(9);
    await page.getByTestId("ear-next-station").click();
    await expect(page).toHaveURL(/atividade=sobe-desce/);
    await page.locator("[data-testid=ear-station][data-station=improviso]").click();
    await expect(page.getByTestId("ear-title")).toContainText("Improviso");
  });

  test("bordão: o mesmo som escrito para cada grupo; o tom fica lembrado", async ({ page }) => {
    await open(page);
    await expect(names(page, "sib")).toHaveText(["Dó"]);
    await expect(names(page, "mib")).toHaveText(["Sol"]);
    await expect(names(page, "do")).toHaveText(["Si♭"]);
    await page.getByTestId("ear-play").click();
    await expect.poll(async () => (await state(page)).drone).toBe(true);
    await page.getByRole("radio", { name: "Mi♭" }).click();
    await expect(names(page, "sib")).toHaveText(["Fá"]);
    await expect(names(page, "mib")).toHaveText(["Dó"]);
    await page.getByRole("button", { name: "Só a tônica" }).click();
    await expect(names(page, "sib")).toHaveText(["Fá", "Dó"]);
    await expect.poll(async () => (await state(page)).fifth).toBe(true);
    // espaço liga e desliga
    await page.keyboard.press("Space");
    await expect.poll(async () => (await state(page)).drone).toBe(false);
    await page.reload();
    await expect(page.getByRole("radio", { name: "Mi♭" })).toHaveAttribute("aria-checked", "true");
  });

  test("sobe ou desce: → revela a resposta certa e → de novo toca a próxima", async ({ page }) => {
    await open(page, "sobe-desce");
    await page.getByTestId("ear-play").click();
    await expect.poll(async () => (await state(page)).played.length).toBe(2);
    await expect(page.getByTestId("ear-answer")).toHaveText("?");
    await page.keyboard.press("ArrowRight");
    const s = await state(page);
    expect(s.revealed).toBe(true);
    await expect(page.getByTestId("ear-answer-label")).toHaveText(
      { up: "Sobe", down: "Desce", same: "Igual" }[s.answer as string]!,
    );
    const d = s.pair.second - s.pair.first;
    expect(s.answer).toBe(d > 0 ? "up" : d < 0 ? "down" : "same");
    await page.keyboard.press("ArrowRight");
    await expect.poll(async () => (await state(page)).revealed).toBe(false);
    await expect(page.getByTestId("ear-answer")).toHaveText("?");
  });

  test("achar a nota: escondida até revelar; cada grupo lê o seu nome", async ({ page }) => {
    await open(page, "achar-a-nota");
    await expect(names(page, "sib")).toHaveText(["?"]);
    await page.getByTestId("ear-play").click();
    // com a tônica antes: duas notas
    await expect.poll(async () => (await state(page)).played.length).toBe(2);
    // a nota fica soando até parar
    await expect.poll(async () => (await state(page)).holding, { timeout: 5000 }).toBe(true);
    await expect(page.getByTestId("ear-play")).toHaveAccessibleName(/Parar/);
    await page.getByTestId("ear-reveal").click();
    expect((await state(page)).holding).toBe(true);
    const [sib, mib, c] = WRITTEN[pitchClass((await state(page)).concert)]!;
    await expect(names(page, "sib")).toHaveText([sib]);
    await expect(names(page, "mib")).toHaveText([mib]);
    await expect(names(page, "do")).toHaveText([c]);
    await page.keyboard.press("Space");
    await expect.poll(async () => (await state(page)).holding).toBe(false);
  });

  test("eco: a frase toca com a contagem e aparece escrita para os três grupos", async ({ page }) => {
    await open(page, "eco");
    // trocar o tamanho sorteia outra frase e já toca
    await page.getByRole("button", { name: "Tamanho: mais" }).click();
    await expect.poll(async () => (await state(page)).played.length).toBe(4);
    await expect(page.getByTestId("ear-caption")).not.toBeEmpty();
    await page.getByTestId("ear-reveal").click();
    const concert: string[] = (await state(page)).concert;
    expect(concert).toHaveLength(4);
    await expect(names(page, "sib")).toHaveText(concert.map((id) => WRITTEN[pitchClass(id)]![0]));
    await expect(names(page, "mib")).toHaveText(concert.map((id) => WRITTEN[pitchClass(id)]![1]));
    // armadura de Sol maior para os Mib (Si♭ de concerto)
    await expect(
      page.locator("[data-testid=written-group][data-group=mib] [data-testid=key-signature]"),
    ).toHaveCount(1);
    // Próximo: outra frase
    for (let i = 0; i < 5; i++) {
      const before: string[] = (await state(page)).concert;
      await page.getByTestId("ear-next").click();
      await expect.poll(async () => (await state(page)).concert).not.toEqual(before);
      await page.getByTestId("ear-reveal").click();
    }
  });

  test("acorde: a terça muda entre maior e menor; o papel de cada um se troca", async ({ page }) => {
    await open(page, "acorde");
    const note = (id: string) =>
      page.locator(`[data-testid=chord-instrument][data-instrument=${id}] [data-testid=chord-note]`);
    // Si♭ maior de concerto: trompete na terça (Ré → Mi), tuba na fundamental (Si♭ → Sol)
    await expect(note("trompete")).toHaveText("Mi");
    await expect(note("tuba")).toHaveText("Sol");
    await expect(note("sax-alto")).toHaveText("Ré"); // quinta: Fá de concerto
    await page.keyboard.press("ArrowRight");
    await expect(note("trompete")).toHaveText("Mi♭");
    expect((await state(page)).quality).toBe("minor");
    await page
      .locator("[data-testid=chord-instrument][data-instrument=trompete] [data-testid=chord-role]")
      .click();
    await expect(note("trompete")).toHaveText("Sol");
    await page.getByTestId("drone-third").click();
    await expect.poll(async () => (await state(page)).drones).toEqual(["third"]);
  });

  test("tocar, parar e revelar não mexem a largura dos botões", async ({ page }) => {
    await open(page, "intervalos");
    const play = page.getByTestId("ear-play");
    const width = async () => (await play.boundingBox())!.width;
    const before = await width();
    const reveal = (await page.getByTestId("ear-reveal").boundingBox())!;
    await play.click();
    await expect(play).toHaveAccessibleName(/Parar/);
    expect(await width()).toBe(before);
    await page.getByTestId("ear-reveal").click();
    const next = (await page.getByTestId("ear-next").boundingBox())!;
    expect([next.x, next.width]).toEqual([reveal.x, reveal.width]);
  });

  test("maior ou menor e intervalos: a resposta revelada confere", async ({ page }) => {
    await open(page, "maior-menor");
    await page.getByTestId("ear-play").click();
    await expect.poll(async () => (await state(page)).played.length).toBe(4);
    await page.getByTestId("ear-reveal").click();
    const q = await state(page);
    await expect(page.getByTestId("ear-answer-label")).toHaveText(q.answer === "major" ? "Maior" : "Menor");
    await expect(names(page, "sib")).toHaveCount(3);

    await page.locator("[data-testid=ear-station][data-station=intervalos]").click();
    // só a quinta
    for (const name of ["Terça menor", "Terça maior", "Oitava"])
      await page.getByRole("button", { name, exact: true }).click();
    await page.keyboard.press("ArrowRight");
    const iv = await state(page);
    expect(iv.answer).toBe("5J");
    await expect(page.getByTestId("ear-answer-label")).toHaveText("Quinta justa");
    await expect(page.getByTestId("ear-answer")).toContainText("Brilha");
    // nota por nota e depois as duas juntas
    await page.getByRole("radio", { name: "Nota por nota e junto" }).click();
    await expect.poll(async () => (await state(page)).played).toHaveLength(3);
    expect((await state(page)).played[2]).toHaveLength(2);
    await page.getByRole("radio", { name: "Juntas" }).click();
    await expect(page.getByRole("radio", { name: "Descendo" })).toHaveCount(0);
  });

  test("ritmo: toca as notas do exercício e revela a partitura", async ({ page }) => {
    await open(page, "ritmo");
    await expect(page.getByTestId("rhythm-staff")).toHaveCount(0);
    await page.getByTestId("ear-play").click();
    const s = await state(page);
    await expect.poll(async () => (await state(page)).played.length).toBe(s.events);
    await page.keyboard.press("ArrowRight");
    // os dois compassos na mesma linha: a pauta é bem mais larga que alta
    const staff = page.getByTestId("rhythm-staff").filter({ visible: true });
    await expect(staff).toHaveCount(1);
    const box = (await staff.boundingBox())!;
    expect(box.width / box.height).toBeGreaterThan(4);
  });

  test("improviso: a pentatônica escrita para cada grupo", async ({ page }) => {
    await open(page, "improviso");
    await expect(names(page, "sib")).toHaveText(["Dó", "Ré", "Mi", "Sol", "Lá", "Dó"]);
    await expect(names(page, "mib")).toHaveText(["Sol", "Lá", "Si", "Ré", "Mi", "Sol"]);
    await page.getByTestId("ear-play").click();
    await expect.poll(async () => (await state(page)).drone).toBe(true);
  });
});
