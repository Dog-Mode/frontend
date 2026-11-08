/** Local OIDC protocol fixture; domain requests use the actual frontend/gateway/CSV Cadastro. */
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

test.skip(process.env.E2E_CLAUDE === "1", "Separate opt-in provider test");
test("login PKCE assinado libera busca real; logout e callback forjado falham fechados", async ({ page, context, baseURL }) => {
  const fixture = JSON.parse(readFileSync(join(process.cwd(), ".integration/gateway.json"), "utf8")) as { jwks_url: string; tokens_url: string };
  const config = { issuer: "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_test", clientId: "client123",
    loginUrl: "https://test.auth.us-east-1.amazoncognito.com", appOrigin: baseURL! };
  let authorize: URL | null = null;
  await context.route("**/api/auth/config", (route) => route.fulfill({ json: config }));
  await context.route(`${config.issuer}/.well-known/jwks.json`, async (route) => {
    const r = await context.request.get(fixture.jwks_url); await route.fulfill({ response: r });
  });
  await context.route(`${config.loginUrl}/oauth2/authorize?*`, async (route) => {
    authorize = new URL(route.request().url()); await route.fulfill({ contentType: "text/html", body: "<h1>Provedor de teste</h1>" });
  });
  await context.route(`${config.loginUrl}/oauth2/token`, async (route) => {
    const form = new URLSearchParams(route.request().postData()!);
    expect(form.get("grant_type")).toBe("authorization_code");
    expect(createHash("sha256").update(form.get("code_verifier")!).digest("base64url")).toBe(authorize!.searchParams.get("code_challenge"));
    const response = await context.request.get(`${fixture.tokens_url}?nonce=${encodeURIComponent(authorize!.searchParams.get("nonce")!)}`);
    await route.fulfill({ response });
  });
  await context.route(`${config.loginUrl}/oauth2/revoke`, (route) => route.fulfill({ status: 200, body: "" }));
  await context.route(`${config.loginUrl}/logout?*`, (route) => route.fulfill({ contentType: "text/html", body: "<h1>Logout de teste</h1>" }));
  await page.goto("/cadastro");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Provedor de teste" })).toBeVisible();
  expect(authorize!.searchParams.get("code_challenge_method")).toBe("S256");
  const state = authorize!.searchParams.get("state")!;
  await page.goto(`/auth/callback?code=valid-code&state=${encodeURIComponent(state)}`);
  await expect(page.getByRole("button", { name: "Sair", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/cadastro$/);
  await page.getByLabel("O que você precisa cadastrar?").fill("valvula esfera 2pol 800# inox forjado a182 f316 rosca npt passagem plena sede ptfe alavanca");
  await page.getByRole("button", { name: "Analisar pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Já existe", exact: true })).toBeVisible();
  await page.screenshot({ path: ".integration/login-csv-busca.png", fullPage: true });
  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Logout de teste" })).toBeVisible();
  await page.goto("/auth/logout");
  expect(await page.evaluate(() => sessionStorage.getItem("dogmode.auth.session"))).toBeNull();
  await page.goto(`/auth/callback?code=replayed&state=${state}`);
  await expect(page.getByRole("alert").filter({ hasText: "Retorno de login inválido" })).toBeVisible();
});
