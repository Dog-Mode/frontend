import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OidcClient, User, UserManager, WebStorageStateStore } from "oidc-client-ts";

const config = {
  issuer: "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_Test",
  clientId: "testclient",
  loginUrl: "https://test.auth.us-east-1.amazoncognito.com",
  appOrigin: window.location.origin,
};
const userKey = `oidc.user:${config.issuer}:${config.clientId}`;
const jwt = (nonce = "expected-nonce") => [
  { alg: "RS256" },
  { sub: "test-user", email: "user@example.com", nonce },
].map((part) => Buffer.from(JSON.stringify(part)).toString("base64url")).join(".") + ".test-signature";

function storeUser(seconds = 900) {
  const user = new User({
    access_token: "test-access", refresh_token: "test-refresh", id_token: jwt(),
    token_type: "Bearer", scope: "openid email profile",
    profile: { sub: "test-user", iss: config.issuer, aud: config.clientId, exp: 9999999999, iat: 1 },
    expires_at: Math.floor(Date.now() / 1000) + seconds,
  });
  sessionStorage.setItem(userKey, user.toStorageString());
}

async function authorization() {
  const client = new OidcClient({
    authority: config.issuer, client_id: config.clientId,
    redirect_uri: `${config.appOrigin}/auth/callback`, response_type: "code", scope: "openid email profile",
    stateStore: new WebStorageStateStore({ store: sessionStorage }),
    metadata: { authorization_endpoint: `${config.loginUrl}/oauth2/authorize` },
  });
  return client.createSigninRequest({ nonce: "expected-nonce", request_type: "si:r" });
}

beforeEach(() => {
  vi.resetModules();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  vi.stubGlobal("crypto", webcrypto);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); sessionStorage.clear(); });

describe("Cognito session using the real OIDC protocol client", () => {
  it("starts code + PKCE login with an explicit unpredictable nonce", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(config)));
    const redirect = vi.spyOn(UserManager.prototype, "signinRedirect").mockResolvedValue();
    const { login } = await import("@/lib/auth/sessao");
    await login();
    expect(redirect.mock.calls[0][0]?.nonce).toMatch(/^[a-f0-9-]{36}$/);
    const request = new URL((await authorization()).url);
    expect(request.searchParams.get("code_challenge_method")).toBe("S256");
    expect(request.searchParams.get("code_challenge")).toBeTruthy();
    expect(request.searchParams.get("response_type")).toBe("code");
  });

  it("consumes state once, clears the callback URL and shares React remounts", async () => {
    const request = await authorization();
    const fetcher = vi.fn().mockImplementation(async (url: string) => url === "/api/auth/config"
      ? Response.json(config)
      : Response.json({ access_token: "issued-access", refresh_token: "issued-refresh", id_token: jwt(), token_type: "Bearer", expires_in: 900 }));
    vi.stubGlobal("fetch", fetcher);
    const { finishLogin, obterToken } = await import("@/lib/auth/sessao");
    const url = `${config.appOrigin}/auth/callback?code=test-code&state=${request.state.id}`;
    window.history.replaceState(null, "", url);
    const first = finishLogin(url);
    expect(window.location.search).toBe("");
    await Promise.all([first, finishLogin(window.location.href)]);
    expect(await obterToken()).toBe("issued-access");
    expect(fetcher.mock.calls.filter(([url]) => String(url).endsWith("/oauth2/token"))).toHaveLength(1);
    expect(sessionStorage.getItem(`oidc.${request.state.id}`)).toBeNull();
    vi.resetModules();
    await expect((await import("@/lib/auth/sessao")).finishLogin(url)).rejects.toThrow("Entre novamente");
    expect(sessionStorage.getItem(userKey)).toBeNull();
  });

  it.each(["missing-state", "wrong-nonce"])("rejects %s without retaining a session", async (scenario) => {
    const request = await authorization();
    storeUser();
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: string) => url === "/api/auth/config"
      ? Response.json(config)
      : Response.json({ access_token: "issued-access", id_token: jwt("tampered"), token_type: "Bearer", expires_in: 900 })));
    const { finishLogin } = await import("@/lib/auth/sessao");
    const query = scenario === "missing-state" ? "code=code" : `code=code&state=${request.state.id}`;
    await expect(finishLogin(`${config.appOrigin}/auth/callback?${query}`)).rejects.toThrow("Entre novamente");
    expect(sessionStorage.getItem(userKey)).toBeNull();
  });

  it("shares concurrent refresh requests", async () => {
    storeUser(30);
    const fetcher = vi.fn().mockImplementation(async (url: string) => url === "/api/auth/config"
      ? Response.json(config)
      : Response.json({ access_token: "renewed", token_type: "Bearer", expires_in: 900 }));
    vi.stubGlobal("fetch", fetcher);
    const { obterToken } = await import("@/lib/auth/sessao");
    expect(await Promise.all([obterToken(), obterToken(), obterToken()])).toEqual(["renewed", "renewed", "renewed"]);
    const requests = fetcher.mock.calls.filter(([url]) => String(url).endsWith("/oauth2/token"));
    expect(requests).toHaveLength(1);
    expect(String(requests[0][1].body)).toContain("grant_type=refresh_token");
  });

  it.each(["refresh-failure", "corrupt-storage"])("clears %s and returns no access token", async (scenario) => {
    storeUser(-1);
    if (scenario === "corrupt-storage") sessionStorage.setItem(userKey, "{bad-json");
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: string) => url === "/api/auth/config"
      ? Response.json(config) : Response.json({ error: "invalid_grant" }, { status: 400 })));
    expect(await (await import("@/lib/auth/sessao")).obterToken()).toBeNull();
    expect(sessionStorage.getItem(userKey)).toBeNull();
  });

  it("does not resurrect a session when logout races refresh", async () => {
    storeUser(10);
    let finishRefresh!: (response: Response) => void;
    const waiting = new Promise<Response>((resolve) => { finishRefresh = resolve; });
    const fetcher = vi.fn().mockImplementation(async (url: string) => url === "/api/auth/config" ? Response.json(config) : waiting);
    vi.stubGlobal("fetch", fetcher);
    const { obterToken, clearSession } = await import("@/lib/auth/sessao");
    const token = obterToken();
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    const clearing = clearSession();
    finishRefresh(Response.json({ access_token: "renewed", expires_in: 900, token_type: "Bearer" }));
    await clearing;
    expect(await token).toBeNull();
    expect(await obterToken()).toBeNull();
    expect(sessionStorage.getItem(userKey)).toBeNull();
  });
});
