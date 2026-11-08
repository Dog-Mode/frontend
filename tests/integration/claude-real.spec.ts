/** Explicit opt-in: one request via the browser; the backend limits all real model calls to three. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

test.skip(process.env.E2E_CLAUDE !== "1", "Paid live Claude verification is opt-in");

test("Claude real pelo frontend pede o atributo decisivo ausente", async ({ context, page }) => {
  const identity: unknown = JSON.parse(readFileSync(join(process.cwd(), ".integration/gateway.json"), "utf8"));
  if (!identity || typeof identity !== "object" || !("token" in identity) || typeof identity.token !== "string")
    throw new Error("Start the test gateway first");
  const token = identity.token;
  await context.route("**/api/gw/v1/**", async (route) => {
    await route.continue({ headers: { ...route.request().headers(), authorization: `Bearer ${token}` } });
  });
  let writes = 0;
  page.on("request", (r) => { if (r.method() === "POST" && r.url().endsWith("/v1/materiais")) writes++; });
  await page.goto("/cadastro");
  await page.getByLabel("O que você precisa cadastrar?").fill("preciso de parafuso sextavado M16 x 60 aco carbono zincado branco DIN 933, nao sei a classe de resistencia");
  await page.getByRole("button", { name: "Analisar pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Falta informação", exact: true })).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText(/CLASSE RESISTENCIA/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Não sei informar" })).toBeVisible();
  expect(writes).toBe(0);
  await page.screenshot({ path: ".integration/claude-real.png", fullPage: true });
});
