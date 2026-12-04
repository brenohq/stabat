import { expect, test } from "@playwright/test";
import { pickPart } from "./helpers";

test.describe("página inicial", () => {
  test("lista os arranjos e filtra pela busca (sem acento)", async ({ page }) => {
    await page.goto("/");
    const cards = page.getByTestId("arrangement-card");
    await expect(cards).toHaveCount(2);
    await page.getByLabel("Buscar arranjo").fill("marcha");
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText("Marcha Grave");
    await page.getByLabel("Buscar arranjo").fill("TÉSTE");
    await expect(cards).toHaveCount(1);
    await page.getByLabel("Buscar arranjo").fill("zzz");
    await expect(page.getByText("Nenhum arranjo encontrado.")).toBeVisible();
  });

  test("selo 'novo' só nos arranjos publicados há 7 dias ou menos", async ({ page }) => {
    // "teste" saiu em 25/11/2026 e "outro" em 10/01/2026
    await page.clock.setFixedTime(new Date("2026-11-28T10:00:00-03:00"));
    await page.goto("/");
    const cards = page.getByTestId("arrangement-card");
    await expect(cards.filter({ hasText: "Arranjo de Teste" }).getByTestId("new-badge")).toHaveText("Novo");
    await expect(cards.filter({ hasText: "Marcha Grave" }).getByTestId("new-badge")).toHaveCount(0);
    // 8 dias depois, já não é novo
    await page.clock.setFixedTime(new Date("2026-12-03T10:00:00-03:00"));
    await page.reload();
    await expect(page.getByTestId("new-badge")).toHaveCount(0);
  });

  test("busca e ordem ocupam a largura toda, a ordem à direita da busca", async ({ page }) => {
    await page.goto("/");
    const input = (await page.getByLabel("Buscar arranjo").boundingBox())!;
    const sort = (await page.locator("#sort").boundingBox())!;
    const main = (await page.locator("main").boundingBox())!;
    expect(sort.x).toBeGreaterThan(input.x + input.width - 1);
    // mesma linha e mesma altura
    expect(Math.abs(sort.y - input.y)).toBeLessThan(2);
    expect(Math.abs(sort.height - input.height)).toBeLessThan(2);
    expect(sort.x + sort.width - input.x).toBeGreaterThan(main.width - 40);
    expect(input.width).toBeGreaterThan(sort.width);
  });

  test("ordena por novos primeiro (padrão) ou em ordem alfabética, e lembra a escolha", async ({ page }) => {
    // "Marcha Grave" passa a ser o mais novo: novos primeiro ≠ ordem alfabética
    await page.route("**/arranjos/index.json", async (route) => {
      const index = (await (await route.fetch()).json()) as { id: string; published: string }[];
      for (const a of index) if (a.id === "outro") a.published = "2026-12-01";
      await route.fulfill({ json: index });
    });
    await page.goto("/");
    const cards = page.getByTestId("arrangement-card").locator("h3");
    const sort = page.locator("#sort");
    await expect(sort).toHaveAttribute("data-value", "newest");
    await expect(sort).toContainText("Novos primeiro");
    await expect(cards).toHaveText(["Marcha Grave", "Arranjo de Teste"]);
    await sort.click();
    await page.getByRole("option", { name: "Ordem alfabética" }).click();
    await expect(sort).toContainText("Ordem alfabética");
    await expect(cards).toHaveText(["Arranjo de Teste", "Marcha Grave"]);
    expect(await page.evaluate(() => localStorage.getItem("stabat.arrangementSort"))).toBe('"alpha"');
    await page.reload();
    await expect(sort).toHaveAttribute("data-value", "alpha");
    await expect(cards).toHaveText(["Arranjo de Teste", "Marcha Grave"]);
  });

  test("'Qual é a sua parte?' pulsa até escolher, e a escolha fica salva", async ({ page }) => {
    await page.goto("/");
    const picker = page.locator("#mypart");
    const card = page.locator(".animate-attention");
    await expect(card).toHaveCount(1);
    await pickPart(page, "#mypart", "tuba-mib-1");
    await expect(card).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("stabat.myPart"))).toContain("tuba-mib-1");
    // atalho direto para a parte nos dois arranjos que têm tuba
    await expect(page.getByRole("link", { name: "Estudar Tuba 1" })).toHaveCount(2);
    await page.reload();
    await expect(picker).toHaveAttribute("data-value", "tuba-mib-1");
    await expect(picker).toContainText("Tuba Mib 1");
  });

  test("seletor de parte: agrupa por família e funciona pelo teclado", async ({ page }) => {
    await page.goto("/");
    const picker = page.locator("#mypart");
    await picker.focus();
    await page.keyboard.press("ArrowDown");
    const list = page.getByRole("listbox", { name: "Minha parte" });
    await expect(list).toBeVisible();
    await expect(list.getByRole("group", { name: "Metais graves" })).toBeVisible();
    await page.keyboard.type("tu");
    await page.keyboard.press("Enter");
    await expect(list).toHaveCount(0);
    await expect(picker).toHaveAttribute("data-value", "tuba-mib-1");
    await expect(picker).toBeFocused();
    // Esc fecha sem trocar; "Limpar escolha" volta ao vazio
    await picker.click();
    await page.keyboard.press("Escape");
    await expect(picker).toHaveAttribute("data-value", "tuba-mib-1");
    await picker.click();
    await page.getByRole("option", { name: "Limpar escolha" }).click();
    await expect(picker).toHaveAttribute("data-value", "");
    expect(await page.evaluate(() => localStorage.getItem("stabat.myPart"))).toBeNull();
  });

  test("cartão inteiro é clicável e leva ao arranjo", async ({ page }) => {
    await page.goto("/");
    const card = page.getByTestId("arrangement-card").first();
    const box = (await card.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + 40); // clica na capa
    await expect(page).toHaveURL(/\/teste$/);
    await expect(page.getByRole("heading", { name: "Arranjo de Teste" })).toBeVisible();
  });

  test("endereço inexistente mostra página de erro", async ({ page }) => {
    await page.goto("/nao-existe");
    await expect(page.getByText("Arranjo não encontrado.")).toBeVisible();
  });
});
