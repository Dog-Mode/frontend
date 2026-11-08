import { join } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function abrirLote(page: Page) {
  await page.goto("/cadastro");
  await expect(page.locator('header[data-modo="mock"]')).toBeAttached();
  await page.getByRole("tab", { name: "Lote" }).click();
}

async function processarDesafio(page: Page) {
  await page.getByRole("button", { name: "Usar os 520 pedidos do desafio" }).click();
  await expect(page.getByRole("heading", { name: "Lote processado" })).toBeVisible({ timeout: 45_000 });
}

test.describe("Cadastro em lote (mock)", () => {
  test("planilha enviada: processa as linhas e exporta o resultado", async ({ page }) => {
    await abrirLote(page);
    await page.locator('input[type="file"][accept=".xlsx,.csv"]').setInputFiles(join(__dirname, "fixtures", "pedidos-amostra.csv"));
    await expect(page.getByRole("heading", { name: "Lote processado" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/25 de 25 pedidos/)).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Exportar resultado" }).click();
    expect((await download).suggestedFilename()).toBe("resultado-lote.csv");
  });

  test("contadores filtram e o painel sugere classe nova para família recorrente", async ({ page }) => {
    await abrirLote(page);
    await processarDesafio(page);
    await page.getByRole("button", { name: /^Fora do PDM: \d+/ }).click();
    const tabela = page.getByRole("table", { name: /Pedidos do lote/ });
    await expect(tabela.getByRole("row").nth(1)).toContainText("Fora do PDM");
    await expect(tabela.getByText("Cadastrado", { exact: true })).toHaveCount(0);
    await tabela.getByRole("button", { name: /Abrir SC-/ }).filter({ hasText: /SC-/ }).first().click();
    const painel = page.getByRole("dialog");
    await expect(painel.getByText(/Família recorrente: sugerir uma classe nova no PDM/)).toBeVisible();
    await painel.getByLabel("Devolver ao solicitante").fill("Item de escritório: compras diretas");
    await painel.getByRole("button", { name: "Devolver" }).click();
    await expect(painel.getByText(/Devolvido ao solicitante/)).toBeVisible();
  });

  test("falta informação: a resposta reprocessa a linha", async ({ page }) => {
    await abrirLote(page);
    await processarDesafio(page);
    await page.getByRole("button", { name: /^Falta informação: \d+/ }).click();
    const tabela = page.getByRole("table", { name: /Pedidos do lote/ });
    // A retentor row (PDM032) asks for the shaft and housing diameters and the width.
    const linha = tabela.getByRole("row").filter({ hasText: "retentor 75 mm 100 mm 13 mm" }).first();
    await linha.getByRole("button", { name: /Abrir/ }).click();
    const painel = page.getByRole("dialog");
    for (const campo of await painel.getByRole("textbox").all()) await campo.fill(campo === null ? "" : "75MM");
    for (const lista of await painel.getByRole("combobox").all()) {
      const valores = await lista.locator("option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
      await lista.selectOption(valores[0]!);
    }
    await painel.getByRole("button", { name: "Reprocessar linha" }).click();
    await expect(painel.getByText(/Reprocessado com as respostas/)).toBeVisible();
  });

  test("possível duplicata: \"É este\" usa o código existente", async ({ page }) => {
    await abrirLote(page);
    await processarDesafio(page);
    await page.getByRole("button", { name: /^Possível duplicata: \d+/ }).click();
    await page.getByRole("table", { name: /Pedidos do lote/ }).getByRole("button", { name: /Abrir/ }).first().click();
    const painel = page.getByRole("dialog");
    await painel.getByRole("button", { name: "É este" }).click();
    await expect(painel.getByText(/É este: \d{8}, confirmado pela cadastrista/)).toBeVisible();
    await expect(painel.getByText("Já existe").first()).toBeVisible();
  });

  test("sem violações de acessibilidade com o lote processado", async ({ page }) => {
    await abrirLote(page);
    await processarDesafio(page);
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  });
});
