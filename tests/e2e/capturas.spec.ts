import { expect, test, type Page } from "@playwright/test";

import { CASOS, escolherClasse, preencherAtributos, preencherSolicitacao } from "./apoio";

/**
 * Screenshots for visual review (CAPTURAS_DIR=<folder> npx playwright test capturas).
 * Skipped in the normal run; the overflow check below always runs.
 */
const PASTA = process.env.CAPTURAS_DIR;
const LARGURAS = [1440, 1024, 768, 390] as const;

async function preparar(page: Page, largura: number, tema: "dark" | "light") {
  await page.setViewportSize({ width: largura, height: largura <= 390 ? 844 : 900 });
  await page.goto("/cadastro");
  await page.evaluate((t) => localStorage.setItem("dogmode.tema", t), tema);
  await page.reload();
  await expect(page.locator('header[data-modo="mock"]')).toBeAttached();
}

async function assentar(page: Page) {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity));
}

async function sem_rolagem_lateral(page: Page) {
  const { largura, conteudo } = await page.evaluate(() => ({
    largura: window.innerWidth,
    conteudo: document.documentElement.scrollWidth,
  }));
  expect(conteudo, "rolagem horizontal na página").toBeLessThanOrEqual(largura);
}

test.describe("layout sem rolagem horizontal", () => {
  for (const largura of LARGURAS) {
    test(`${largura}px, resultado de possível duplicata`, async ({ page }) => {
      await preparar(page, largura, "dark");
      await sem_rolagem_lateral(page);
      await preencherSolicitacao(page);
      await escolherClasse(page, CASOS.possivel.busca, CASOS.possivel.classe);
      await preencherAtributos(page, CASOS.possivel.valores);
      await expect(page.getByText("Possível duplicata").first()).toBeVisible();
      await sem_rolagem_lateral(page);
    });
  }
});

test.describe("capturas", () => {
  test.skip(!PASTA, "defina CAPTURAS_DIR para gerar as capturas");
  for (const tema of ["dark", "light"] as const) {
    for (const largura of [1440, 390] as const) {
      test(`${tema} ${largura}`, async ({ page }) => {
        const foto = async (nome: string, inteira = true) => {
          await assentar(page);
          // A full-page shot stitches the viewport; sticky layers would show up mid-page, so they
          // sit in the flow just for that shot. Viewport shots keep the real sticky behaviour.
          const estilo = inteira
            ? await page.addStyleTag({ content: "header, .sticky, .md\\:sticky, .lg\\:sticky, [data-barra-inferior] { position: static !important; }" })
            : null;
          await page.screenshot({ path: `${PASTA}/${largura}-${tema}-${nome}.png`, fullPage: inteira });
          await estilo?.evaluate((el) => (el as Element).remove());
        };
        await preparar(page, largura, tema);
        await foto("01-vazio");

        await preencherSolicitacao(page);
        await page.getByRole("combobox", { name: /O que é o material/ }).fill("rolamento de esferas");
        await expect(page.getByRole("listbox", { name: "Classes PDM sugeridas" }).getByRole("option").first()).toBeVisible();
        // Bring the open list into the viewport: the shot is of the suggestions, not of the form above.
        await page.getByRole("region", { name: /Etapa 2/ }).evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 80 }));
        await foto("02-busca-classe", false);
        await page.getByRole("listbox", { name: "Classes PDM sugeridas" }).getByRole("option", { name: /PDM020/ }).click();
        await preencherAtributos(page, { REFERENCIA: "6205-2RS/C3" });
        await foto("03-preenchendo");
        await preencherAtributos(page, { VEDACAO: "BORRACHA AMBOS LADOS", FOLGA: "C3" });
        await expect(page.getByText(/Consultando a base|candidatos/).first()).toBeVisible();
        await page.getByRole("region", { name: /Etapa 4/ }).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${PASTA}/${largura}-${tema}-04-buscando.png` });
        await expect(page.getByText("Possível duplicata").first()).toBeVisible();
        await foto("05-possivel-duplicata");
        if (largura === 390) {
          await page.getByRole("button", { name: /Porta de qualidade/ }).click();
          await foto("06-porta-aberta", false);
          await page.getByRole("button", { name: /Porta de qualidade/ }).click();
        }
        await page.getByRole("button", { name: "É diferente: cadastrar" }).click();
        await page.getByRole("dialog").getByLabel(/Justificativa/).fill("Candidatos sem confirmação da graxa de alta temperatura pedida na ficha");
        await foto("07-justificativa", false);
        await page.keyboard.press("Escape");

        await page.reload();
        await preencherSolicitacao(page);
        await escolherClasse(page, CASOS.jaExiste.busca, CASOS.jaExiste.classe);
        await preencherAtributos(page, CASOS.jaExiste.valores);
        await expect(page.getByRole("button", { name: "Usar este código" })).toBeVisible();
        await foto("08-ja-existe");

        await page.reload();
        await preencherSolicitacao(page);
        await escolherClasse(page, CASOS.novo.busca, CASOS.novo.classe);
        await preencherAtributos(page, CASOS.novo.valores);
        await expect(page.getByText("Item novo")).toBeVisible();
        await foto("09-item-novo");
        await page.getByRole("button", { name: "Cadastrar material" }).click();
        await expect(page.getByRole("heading", { name: "Material gravado na base" })).toBeVisible();
        await foto("10-cadastrado");
      });
    }
  }
});

function fotografo(page: Page, largura: number, tema: string) {
  return async (nome: string, inteira = true) => {
    await assentar(page);
    const estilo = inteira
      ? await page.addStyleTag({ content: "header, .sticky, .md\:sticky, .lg\:sticky, [data-barra-inferior] { position: static !important; }" })
      : null;
    await page.screenshot({ path: `${PASTA}/${largura}-${tema}-${nome}.png`, fullPage: inteira });
    await estilo?.evaluate((el) => (el as Element).remove());
  };
}

test.describe("capturas do lote", () => {
  test.skip(!PASTA, "defina CAPTURAS_DIR para gerar as capturas");
  for (const tema of ["dark", "light"] as const) {
    for (const largura of [1440, 390] as const) {
      test(`lote ${tema} ${largura}`, async ({ page }) => {
        const foto = fotografo(page, largura, tema);
        await preparar(page, largura, tema);
        await page.getByRole("tab", { name: "Lote" }).click();
        await foto("20-lote-envio");
        await page.getByRole("button", { name: "Usar os 520 pedidos do desafio" }).click();
        await expect(page.getByText(/de 520 pedidos/)).toBeVisible();
        await page.waitForTimeout(1200);
        await page.screenshot({ path: `${PASTA}/${largura}-${tema}-21-lote-processando.png` });
        await expect(page.getByRole("heading", { name: "Lote processado" })).toBeVisible({ timeout: 45_000 });
        await page.getByRole("button", { name: /^Possível duplicata: \d+/ }).click();
        await foto("22-lote-filtro", false);
        const abrir = largura >= 768
          ? page.getByRole("table", { name: /Pedidos do lote/ }).getByRole("button", { name: /Abrir/ }).first()
          : page.getByRole("listitem").getByRole("button").first();
        await abrir.click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await foto("23-lote-painel", false);
      });
    }
  }
});
