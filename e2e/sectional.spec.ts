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
    // Si♭ de concerto: Dó para o trompete
    expect((await state(page)).written[0]).toBe("C4");
    await expect(page.getByTestId("sectional-key")).toContainText("Dó maior escrito, que soa Si♭ maior");
    await page.getByRole("radio", { name: "Fá" }).click();
    expect((await state(page)).written[0]).toBe("F4");
    await page.reload();
    await expect(page.getByRole("radio", { name: "Fá" })).toHaveAttribute("aria-checked", "true");
    // sax alto em Mi♭ concerto: escreve Dó
    await page.locator("#study-instrument").click();
    await page.getByRole("option", { name: "Sax Alto Mib" }).click();
    await expect.poll(async () => (await state(page)).inst).toBe("sax-alto");
    await expect(page.getByTestId("sectional-key")).toContainText("soa Mi♭ maior");
    expect((await state(page)).written[0]).toMatch(/^C/);
  });

  test("ouvir o exemplo: toca na altura de concerto do naipe e para com espaço", async ({ page }) => {
    await open(page, "articulacoes");
    await page.getByRole("radio", { name: "Staccato" }).click();
    await expect(staff(page).locator("[data-testid=phrase-note][data-articulation=staccato]")).toHaveCount(6);
    await page.getByTestId("ear-play").click();
    await expect.poll(async () => (await state(page)).playing).toBe(true);
    const s = await state(page);
    // Dó4 escrito no trompete = Si♭3 (MIDI 58); staccato = uma emissão por nota
    expect(s.played[0]).toEqual([58]);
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
  });

  test("dois compassos: → sorteia outra frase; os nomes das notas podem sumir", async ({ page }) => {
    await open(page, "dois-compassos");
    expect((await state(page)).measures).toBe(2);
    const before = JSON.stringify((await state(page)).written);
    let changed = false;
    for (let i = 0; i < 5 && !changed; i++) {
      await page.keyboard.press("ArrowRight");
      changed = JSON.stringify((await state(page)).written) !== before;
    }
    expect(changed).toBe(true);
    await expect(staff(page).getByTestId("phrase-name").first()).toBeVisible();
    await page.getByTestId("phrase-names-toggle").click();
    await expect(staff(page).getByTestId("phrase-name")).toHaveCount(0);
  });
});
