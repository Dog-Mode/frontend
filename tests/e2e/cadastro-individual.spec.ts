import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { CASOS, escolherClasse, preencherAtributos, preencherSolicitacao } from "./apoio";

test.describe("Cadastro individual (mock)", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/cadastro");
    await expect(page.locator('header[data-modo="mock"]')).toBeAttached();
  });

  test("já existe: encontra o código e usa", async ({ page }) => {
    const c = CASOS.jaExiste;
    await preencherSolicitacao(page);
    await escolherClasse(page, c.busca, c.classe);
    await preencherAtributos(page, c.valores);
    await expect(page.getByText("Já existe").first()).toBeVisible();
    await expect(page.getByText(c.codigo).first()).toBeVisible();
    await page.getByRole("button", { name: "Usar este código" }).click();
    await expect(page.getByRole("heading", { name: `Código ${c.codigo} usado no pedido` })).toBeVisible();
  });

  test("possível duplicata: compara e exige justificativa para cadastrar", async ({ page }) => {
    const c = CASOS.possivel;
    await preencherSolicitacao(page);
    await escolherClasse(page, c.busca, c.classe);
    await preencherAtributos(page, c.valores);
    await expect(page.getByText("Possível duplicata").first()).toBeVisible();
    for (const codigo of c.codigos) await expect(page.getByRole("tab", { name: codigo })).toBeVisible();
    await page.getByRole("button", { name: "É diferente: cadastrar" }).click();
    const dialogo = page.getByRole("dialog");
    await expect(dialogo.getByRole("button", { name: "Cadastrar material" })).toBeDisabled();
    await dialogo.getByLabel(/Justificativa/).fill("Pedido exige vedação 2RS com graxa de alta temperatura conforme ficha");
    await dialogo.getByRole("button", { name: "Cadastrar material" }).click();
    await expect(page.getByRole("heading", { name: "Material gravado na base" })).toBeVisible();
    await expect(page.getByText(c.codigos[0]!).first()).toBeVisible();
  });

  test("item novo: cadastra e mostra o registro com a origem de cada coluna", async ({ page }) => {
    const c = CASOS.novo;
    await preencherSolicitacao(page);
    await escolherClasse(page, c.busca, c.classe);
    await preencherAtributos(page, c.valores);
    await expect(page.getByText("Item novo")).toBeVisible();
    await expect(page.getByText(/Parecidos, mas diferentes/)).toBeVisible();
    await page.getByRole("button", { name: "Cadastrar material" }).click();
    await expect(page.getByRole("heading", { name: "Material gravado na base" })).toBeVisible();
    const tabela = page.getByRole("table", { name: /Registro do material/ });
    for (const coluna of ["CODIGO_MATERIAL", "DESCRICAO_CURTA", "NCM", "USUARIO_CRIACAO", "ESTOQUE_ATUAL"]) {
      await expect(tabela.getByText(coluna, { exact: true })).toBeVisible();
    }
    await expect(tabela.getByText("7318.15.00")).toBeVisible();
  });

  test("busca de classe navegável só pelo teclado", async ({ page }) => {
    const entrada = page.getByRole("combobox", { name: /O que é o material/ });
    await entrada.focus();
    await page.keyboard.type("rolamento");
    await expect(page.getByRole("listbox", { name: "Classes PDM sugeridas" }).getByRole("option").first()).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await expect(entrada).toHaveAttribute("aria-activedescendant", /op-1/);
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Trocar classe" })).toBeVisible();
  });

  test("busca sem resultado mostra o estado vazio", async ({ page }) => {
    await page.getByRole("combobox", { name: /O que é o material/ }).fill("cafe expresso");
    await expect(page.getByText(/Nenhuma classe do PDM/)).toBeVisible();
  });

  for (const tema of ["dark", "light"] as const) {
    test(`sem violações de acessibilidade (tema ${tema})`, async ({ page }) => {
      await page.evaluate((t) => localStorage.setItem("dogmode.tema", t), tema);
      await page.reload();
      await preencherSolicitacao(page);
      await escolherClasse(page, CASOS.possivel.busca, CASOS.possivel.classe);
      await preencherAtributos(page, CASOS.possivel.valores);
      await expect(page.getByText("Possível duplicata").first()).toBeVisible();
      // Contrast is measured on the settled screen, not halfway through an entrance fade.
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    });
  }
});
