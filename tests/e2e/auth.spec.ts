import { expect, test, type Page } from "@playwright/test";

const loginUrl = "https://test.auth.us-east-1.amazoncognito.com";
const issuer = "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_Test";

async function configure(page: Page, baseURL: string, badNonce = false) {
  let nonce = "";
  let refreshes = 0;
  await page.route("**/api/auth/config", (route) => route.fulfill({ json: {
    issuer, clientId: "testclient", loginUrl, appOrigin: baseURL,
  } }));
  await page.route(`${loginUrl}/oauth2/authorize?**`, async (route) => {
    const url = new URL(route.request().url());
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(url.searchParams.get("response_type")).toBe("code");
    nonce = url.searchParams.get("nonce") ?? "";
    expect(nonce).not.toBe("");
    await route.fulfill({ status: 302, headers: {
      location: `${baseURL}/auth/callback?code=test-code&state=${url.searchParams.get("state")}`,
    } });
  });
  await page.route(`${loginUrl}/oauth2/token`, async (route) => {
    const body = new URLSearchParams(route.request().postData() ?? "");
    if (body.get("grant_type") === "refresh_token") refreshes++;
    else expect(body.get("code_verifier")).toBeTruthy();
    const idToken = [
      { alg: "RS256" },
      { sub: "test-user", email: "user@example.com", nonce: badNonce ? "wrong" : nonce },
    ].map((value) => Buffer.from(JSON.stringify(value)).toString("base64url")).join(".") + ".test-signature";
    await route.fulfill({ json: {
      access_token: refreshes ? "refreshed-access" : "test-access",
      refresh_token: "test-refresh", id_token: idToken, token_type: "Bearer", expires_in: 900,
    }, headers: { "access-control-allow-origin": baseURL } });
  });
  return { refreshes: () => refreshes };
}

test("login, reload, refresh, bearer forwarding and logout despite failed revocation", async ({ page, baseURL }) => {
  const protocol = await configure(page, baseURL!);
  await page.goto("/cadastro");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sair", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/cadastro$/);
  await page.reload();
  await expect(page.getByRole("button", { name: "Sair", exact: true })).toBeVisible();
  await page.evaluate(() => {
    const key = Object.keys(sessionStorage).find((key) => key.startsWith("oidc.user:"))!;
    const user = JSON.parse(sessionStorage.getItem(key)!);
    user.expires_at = Math.floor(Date.now() / 1000) + 30;
    sessionStorage.setItem(key, JSON.stringify(user));
  });
  let bearer = "";
  await page.route("**/api/saneamento/saude", async (route) => {
    bearer = route.request().headers().authorization;
    await route.fulfill({ json: { status: "ok", versao: "test", provedor_padrao: "claude", chave_configurada: false } });
  });
  await page.goto("/saneamento");
  await expect.poll(() => bearer).toBe("Bearer refreshed-access");
  expect(protocol.refreshes()).toBe(1);
  await page.route(`${loginUrl}/oauth2/revoke`, (route) => route.fulfill({ status: 503, headers: { "access-control-allow-origin": baseURL! } }));
  await page.route(`${loginUrl}/logout?**`, async (route) => {
    const url = new URL(route.request().url());
    expect(url.searchParams.get("client_id")).toBe("testclient");
    expect(url.searchParams.get("logout_uri")).toBe(`${baseURL}/auth/logout`);
    await route.fulfill({ status: 302, headers: { location: `${baseURL}/auth/logout` } });
  });
  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Você saiu");
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith("oidc.user:")))).toEqual([]);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("oidc.")))).toEqual([]);
});

test("rejects a mismatched nonce and removes callback secrets", async ({ page, baseURL }) => {
  await configure(page, baseURL!, true);
  await page.goto("/cadastro");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("region", { name: "Entrar", exact: true }).getByRole("alert")).toContainText("Não foi possível confirmar");
  await expect(page).toHaveURL(`${baseURL}/auth/callback`);
  expect(await page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith("oidc.user:")))).toEqual([]);
});

test("rejects an unsolicited callback without exchanging a code", async ({ page, baseURL }) => {
  await configure(page, baseURL!);
  let exchanges = 0;
  page.on("request", (request) => { if (request.url().endsWith("/oauth2/token")) exchanges++; });
  const response = await page.goto("/auth/callback?code=untrusted&state=unknown");
  expect(response?.headers()["referrer-policy"]).toBe("no-referrer");
  await expect(page.getByRole("region", { name: "Entrar", exact: true }).getByRole("alert")).toContainText("Não foi possível confirmar");
  await expect(page).toHaveURL(`${baseURL}/auth/callback`);
  expect(exchanges).toBe(0);
});
