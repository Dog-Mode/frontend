/** Real network responses end to end. Only the signed test identity is added to browser requests. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const VALVULA = "valvula esfera 2pol 800# inox forjado a182 f316 rosca npt passagem plena sede ptfe alavanca";
const PARAFUSO = "parafuso sextavado m16 x 60 aco carbono zincado branco din 933";

test.skip(process.env.E2E_CLAUDE === "1", "Use the separate bounded live-Claude browser case");

async function analisar(page: Page, texto: string, anexo = "") {
  await page.getByLabel("O que você precisa cadastrar?").fill(texto);
  if (anexo) await page.getByLabel("Texto da ficha técnica (opcional)").fill(anexo);
  await page.getByRole("button", { name: "Analisar pedido", exact: true }).click();
}

test.describe("Pedido assistido: frontend + Rust gateway + Cadastro + PostgreSQL", () => {
  test.beforeEach(async ({ context, page }) => {
    const identity: unknown = JSON.parse(readFileSync(join(process.cwd(), ".integration/gateway.json"), "utf8"));
    if (!identity || typeof identity !== "object" || !("token" in identity) || typeof identity.token !== "string")
      throw new Error("Start the cfg(test) gateway harness first");
    const token = identity.token;
    await context.route("**/api/gw/v1/**", async (route) => {
      // Continue to the real Next proxy/gateway; no route.fulfill, response fixture or internal token.
      await route.continue({ headers: { ...route.request().headers(), authorization: `Bearer ${token}` } });
    });
    await page.goto("/cadastro");
    await expect(page.getByRole("heading", { name: "Pedido assistido" })).toBeVisible();
  });

  test("reutiliza código existente, com comparação e sem gravar material", async ({ page }) => {
    let writes = 0;
    page.on("request", (request) => { if (request.method() === "POST" && request.url().endsWith("/v1/materiais")) writes++; });
    await analisar(page, VALVULA);
    await expect(page.getByRole("heading", { name: "Já existe", exact: true })).toBeVisible();
    await expect(page.getByRole("table", { name: "Comparação com 10293847" })).toBeVisible();
    await expect(page.getByText("10293847", { exact: true })).toBeVisible();
    expect(writes).toBe(0);
    await page.screenshot({ path: ".integration/integration-ja-existe.png", fullPage: true });
    const requestId = await page.evaluate(() => sessionStorage.getItem("dogmode.pedido_assistido"));
    await page.reload();
    await expect(page.getByRole("heading", { name: "Já existe", exact: true })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem("dogmode.pedido_assistido"))).toBe(requestId);
  });

  test("esclarece no mesmo pedido, aprova explicitamente, persiste e encontra o novo material", async ({ page }) => {
    let writes = 0;
    page.on("request", (request) => { if (request.method() === "POST" && request.url().endsWith("/v1/materiais")) writes++; });
    await analisar(page, PARAFUSO);
    await expect(page.getByRole("heading", { name: "Falta informação", exact: true })).toBeVisible();
    const before = await page.evaluate(() => sessionStorage.getItem("dogmode.pedido_assistido"));
    await page.getByLabel("Complemento do pedido").fill("classe de resistencia 8.8");
    await page.getByRole("button", { name: "Enviar complemento" }).click();
    await expect(page.getByRole("heading", { name: "Item novo", exact: true })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem("dogmode.pedido_assistido"))).toBe(before);
    expect(writes).toBe(0);
    const approve = page.getByRole("button", { name: "Aprovar atributos e cadastrar" });
    await expect(approve).toBeDisabled();
    for (const checkbox of await page.getByRole("checkbox", { name: /Revisei/ }).all()) await checkbox.check();
    await expect(approve).toBeEnabled();
    await approve.click();
    await expect(page.getByRole("heading", { name: "Registro confirmado no backend" })).toBeVisible();
    expect(writes).toBe(1);
    await page.screenshot({ path: ".integration/integration-material-gravado.png", fullPage: true });
    await page.getByRole("button", { name: "Novo pedido", exact: true }).click();
    await analisar(page, PARAFUSO + " 8.8");
    await expect(page.getByRole("heading", { name: "Já existe", exact: true })).toBeVisible();
    expect(writes).toBe(1);
  });

  test("enriquecimento tem fonte, fica proposto e não grava nem confirma identidade sozinho", async ({ page }) => {
    await analisar(page, "rolamento SKF 6206-2RSH folga normal", "6206-2RSH VEDACAO: BORRACHA AMBOS LADOS");
    await expect(page.getByRole("heading", { name: "Possível duplicata", exact: true })).toBeVisible();
    await expect(page.getByText("Proposto, aguardando validação", { exact: true })).toBeVisible();
    await expect(page.getByText("ANEXO", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Aprovar atributos e cadastrar" })).toBeDisabled();
    await expect(page.getByRole("table", { name: "Comparação com 4001" }).getByText("PROPOSTO", { exact: true })).toBeVisible();
    await page.screenshot({ path: ".integration/integration-enriquecimento.png", fullPage: true });
  });

  test("não sei mantém o contexto e encaminha para revisão", async ({ page }) => {
    await analisar(page, PARAFUSO);
    await expect(page.getByRole("heading", { name: "Falta informação", exact: true })).toBeVisible();
    const before = await page.evaluate(() => sessionStorage.getItem("dogmode.pedido_assistido"));
    await page.getByRole("button", { name: "Não sei informar" }).click();
    await expect(page.getByText("Fila: INFORMACAO INSUFICIENTE")).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem("dogmode.pedido_assistido"))).toBe(before);
  });

  test("falha de conexão preserva o pedido e permite retomar sem outro envio", async ({ page }) => {
    let submissions = 0;
    page.on("request", (r) => { if (r.method() === "POST" && r.url().endsWith("/v1/pedidos")) submissions++; });
    await page.route("**/api/gw/v1/pedidos/*", (route) => route.abort("connectionreset"));
    await analisar(page, VALVULA);
    await expect(page.getByRole("alert").filter({ hasText: "conexão foi interrompida" })).toBeVisible();
    const saved = await page.evaluate(() => sessionStorage.getItem("dogmode.pedido_assistido"));
    expect(saved).toBeTruthy();
    await page.unroute("**/api/gw/v1/pedidos/*");
    await page.getByRole("button", { name: "Atualizar pedido" }).click();
    await expect(page.getByRole("heading", { name: "Já existe", exact: true })).toBeVisible();
    expect(submissions).toBe(1);
    expect(await page.evaluate(() => sessionStorage.getItem("dogmode.pedido_assistido"))).toBe(saved);
  });

  test("evidências e comparação cabem no celular", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await analisar(page, "rolamento SKF 6206-2RSH folga normal", "6206-2RSH VEDACAO: BORRACHA AMBOS LADOS");
    await expect(page.getByText("Proposto, aguardando validação", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await page.screenshot({ path: ".integration/integration-mobile.png", fullPage: true });
  });
});

test("sem identidade, a interface não usa mocks nem grava", async ({ page }) => {
  await page.goto("/cadastro");
  await analisar(page, VALVULA);
  await expect(page.getByRole("alert").filter({ hasText: "Sessão ausente ou vencida" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Já existe", exact: true })).not.toBeVisible();
});
