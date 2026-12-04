import { expect, test, type Page } from "@playwright/test";

const URL = "/dinamicas/ensaio-de-naipes";

const state = (page: Page): Promise<Record<string, any>> =>
  page.evaluate(() => (window as any).__stabat.sectional.state());

/** a pauta que está à vista (há uma para a TV e outra para o celular) */
const staff = (page: Page) => page.locator("[data-testid=phrase-staff]:visible");

async function open(page: Page, station?: string, naipe = "trompete") {
  await page.addInitScript((id) => localStorage.setItem("stabat.dinamicas.naipe", JSON.stringify(id)), naipe);
  await page.goto(station ? `${URL}?atividade=${station}` : URL);
  await expect(page.getByTestId("ear-title")).toBeVisible();
}

test.describe("dinâmicas em grupo", () => {
  test("seção escondida: nenhum link nos Estudos nem no menu; o endereço antigo da Percepção redireciona", async ({
    page,
  }) => {
    await page.goto("/estudos");
    await expect(page.getByTestId("lesson-card").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Percepção em Grupo" })).toHaveCount(0);
    await expect(page.locator("a[href^='/dinamicas']")).toHaveCount(0);
    await page.getByRole("button", { name: "Menu" }).click();
    await expect(page.locator("a[href^='/dinamicas']")).toHaveCount(0);

    await page.goto("/estudos/percepcao-em-grupo?atividade=eco");
    await expect(page).toHaveURL(/\/dinamicas\/percepcao-em-grupo\?atividade=eco$/);

    await page.goto("/dinamicas");
    await expect(page.getByTestId("lesson-card")).toHaveCount(2);
    await page.getByRole("link", { name: "Ensaio de Naipes" }).click();
    await expect(page).toHaveURL(new RegExp(`${URL}$`));
    await expect(page.getByTestId("ear-title")).toContainText("Notas longas");
  });
});

test.describe("ensaio de naipes", () => {
  test("a frase sai escrita para o naipe: trocar o tom e o naipe muda as notas", async ({ page }) => {
    await open(page);
    // Si♭ de concerto: Dó maior para o trompete (nada de acidente)
    await expect(page.getByTestId("sectional-key")).toContainText("Dó maior escrito, que soa Si♭ maior");
    for (const id of (await state(page)).written) expect(id).toMatch(/^[A-G]\d$/);
    // Fá de concerto: Sol maior (todo Fá é Fá♯)
    await page.getByRole("radio", { name: "Sol" }).click();
    await expect(page.getByTestId("sectional-key")).toContainText("Sol maior escrito, que soa Fá maior");
    for (const id of (await state(page)).written) expect(id).not.toMatch(/^F\d$/);
    await page.reload();
    await expect(page.getByRole("radio", { name: "Sol" })).toHaveAttribute("aria-checked", "true");
    // sax alto em Mi♭ concerto: escreve Dó
    await page.locator("#study-instrument").click();
    await page.getByRole("option", { name: "Sax Alto Mib" }).click();
    await expect.poll(async () => (await state(page)).inst).toBe("sax-alto");
    await expect(page.getByTestId("sectional-key")).toContainText("Ré maior escrito, que soa Fá maior");
  });

  test("ouvir o exemplo: toca na altura de concerto do naipe e para com espaço", async ({ page }) => {
    await open(page, "articulacoes");
    await page.getByRole("radio", { name: "Staccato" }).click();
    await expect(staff(page).locator("[data-testid=phrase-note][data-articulation=staccato]")).toHaveCount(6);
    await page.getByTestId("ear-play").click();
    await expect.poll(async () => (await state(page)).playing).toBe(true);
    const s = await state(page);
    // o trompete soa um tom abaixo do escrito; staccato = uma emissão por nota
    expect(s.played[0]).toEqual([s.writtenMidi[0] - 2]);
    expect(s.played).toHaveLength(7);
    await page.keyboard.press("Space");
    await expect.poll(async () => (await state(page)).playing).toBe(false);

    await page.getByRole("radio", { name: "Legato" }).click();
    await expect(staff(page).getByTestId("phrase-slur")).toHaveCount(1);
    await page.getByTestId("ear-play").click();
    await expect.poll(async () => (await state(page)).played.length).toBe(1);
  });

  test("cada atividade desenha o que pratica", async ({ page }) => {
    await open(page, "glissando", "trombone");
    await expect(staff(page).getByTestId("phrase-gliss")).toHaveCount(2);
    await page.locator("[data-testid=ear-station][data-station=apogiaturas]").click();
    await expect(staff(page).getByTestId("phrase-grace")).toHaveCount(5);
    await page.locator("[data-testid=ear-station][data-station=dinamicas]").click();
    await page.getByRole("radio", { name: "Crescendo" }).click();
    await expect(staff(page).locator("[data-testid=phrase-hairpin][data-kind=cresc]")).toHaveCount(1);
    await expect(staff(page).getByTestId("phrase-dynamic")).toHaveText(["p", "f"]);
    await page.getByRole("radio", { name: "ff", exact: true }).click();
    await expect(staff(page).getByTestId("phrase-dynamic")).toHaveText(["ff"]);
    await page.locator("[data-testid=ear-station][data-station=trinado]").click();
    // medido: semicolcheias ligadas e o trinado, duas vezes
    await expect(staff(page).getByTestId("phrase-trill")).toHaveCount(2);
    await expect(staff(page).getByTestId("phrase-slur")).toHaveCount(2);
    await page.getByRole("radio", { name: "Só o trinado" }).click();
    await expect(staff(page).getByTestId("phrase-trill")).toHaveCount(3);
    await expect(staff(page).getByTestId("phrase-slur")).toHaveCount(0);
    await page.locator("[data-testid=ear-station][data-station=tremolo]").click();
    await expect(staff(page).locator("[data-testid=phrase-tremolo][data-strokes='1']")).toHaveCount(3);
    await page.getByRole("radio", { name: "Entre duas notas" }).click();
    await page.getByRole("radio", { name: "3 traços · rápido" }).click();
    await expect(staff(page).locator("[data-testid=phrase-tremolo][data-strokes='3']")).toHaveCount(2);
    await page.locator("[data-testid=ear-station][data-station=vibrato]").click();
    await expect(staff(page).locator("[data-testid=phrase-vibrato][data-value='4']")).toHaveCount(2);
    await expect(staff(page).getByTestId("phrase-slur")).toHaveCount(2);
    await page.getByRole("radio", { name: "Livre" }).click();
    await page.getByRole("radio", { name: "Vibrato o tempo todo" }).click();
    await expect(staff(page).locator("[data-testid=phrase-vibrato][data-value=livre]")).toHaveCount(2);
    await expect(staff(page).getByTestId("phrase-slur")).toHaveCount(0);
  });

  test('toda atividade tem "Outro": → e o botão sorteiam outra frase', async ({ page }) => {
    await open(page);
    const ids = await page.getByTestId("ear-station").evaluateAll((bs) => bs.map((b) => b.dataset.station!));
    expect(ids).toHaveLength(17);
    for (const id of ids) {
      await page.locator(`[data-testid=ear-station][data-station=${id}]`).click();
      await expect.poll(async () => (await state(page)).station).toBe(id);
      // a mesma sequência de notas com outro ritmo também é outra frase
      const before = (await state(page)).fingerprint;
      await page.keyboard.press("ArrowRight");
      await expect.poll(async () => (await state(page)).fingerprint, id).not.toBe(before);
      const again = (await state(page)).fingerprint;
      await page.getByTestId("ear-next").click();
      await expect.poll(async () => (await state(page)).fingerprint, id).not.toBe(again);
    }
  });

  test("dois compassos: dois compassos, sem os nomes das notas", async ({ page }) => {
    await open(page, "dois-compassos");
    expect((await state(page)).measures).toBe(2);
    await expect(staff(page).locator("[data-testid=phrase-note]").first()).toBeVisible();
    await expect(page.getByTestId("phrase-names-toggle")).toHaveCount(0);
    await expect(page.getByText("Nomes das notas")).toHaveCount(0);
  });

  test("ligaduras de harmônicos: a digitação em cima de cada compasso; grupos A e B na pergunta e resposta", async ({
    page,
  }) => {
    await open(page, "harmonicos", "trombone");
    await expect(staff(page).getByTestId("phrase-label")).toHaveCount(3);
    await expect(staff(page).getByTestId("phrase-label").first()).toContainText("pos.");
    await expect(staff(page).getByTestId("phrase-slur")).toHaveCount(3);
    await page.locator("[data-testid=ear-station][data-station=pergunta-resposta]").click();
    await expect(staff(page).getByTestId("phrase-label")).toHaveText(["Grupo A", "Grupo B"]);
    await page.getByRole("radio", { name: "2 compassos cada" }).click();
    await expect.poll(async () => (await state(page)).measures).toBe(4);
    await page.locator("[data-testid=ear-station][data-station=sincope]").click();
    await expect.poll(async () => (await state(page)).measures).toBe(3);
  });
});
