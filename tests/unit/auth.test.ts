import { webcrypto } from "node:crypto";
import { beforeAll, beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { validarConfigAuth, type ConfigAuth } from "@/lib/auth/config";
import { concluirLogin, obterToken, validarJwt } from "@/lib/auth/sessao";

const c: ConfigAuth = { issuer: "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_Test",
  clientId: "client123", loginUrl: "https://test.auth.us-east-1.amazoncognito.com", appOrigin: window.location.origin };
let key: Parameters<typeof webcrypto.subtle.sign>[1], jwk: JsonWebKey;
const base64 = (b: Uint8Array) => Buffer.from(b).toString("base64url");
async function signed(extra: Record<string, unknown> = {}) {
  const header = base64(new TextEncoder().encode(JSON.stringify({ alg: "RS256", kid: "auth-test" })));
  const payload = base64(new TextEncoder().encode(JSON.stringify({ iss: c.issuer, sub: "person1", token_use: "access",
    client_id: c.clientId, exp: Math.floor(Date.now() / 1000) + 900, iat: Math.floor(Date.now() / 1000),
    "cognito:groups": ["User"], ...extra })));
  const signature = await webcrypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${base64(new Uint8Array(signature))}`;
}
beforeAll(async () => {
  const pair = await webcrypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  key = pair.privateKey;
  jwk = { ...await webcrypto.subtle.exportKey("jwk", pair.publicKey), kid: "auth-test", use: "sig" } as JsonWebKey;
});
beforeEach(() => {
  sessionStorage.clear();
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url === "/api/auth/config") return Response.json(c);
    if (url.endsWith("/jwks.json")) return Response.json({ keys: [jwk] });
    throw new Error("Unexpected auth request");
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe("Cognito protocol", () => {
  it("accepts only valid runtime origins and issuer shapes", () => {
    expect(validarConfigAuth(c)).toEqual(c);
    for (const change of [{ issuer: "https://evil.test/pool" }, { loginUrl: "http://login.test" },
      { appOrigin: "https://app.test/callback" }, { clientId: "has secret" }])
      expect(() => validarConfigAuth({ ...c, ...change })).toThrow();
  });
  it("validates signature, audience, group, expiry and nonce", async () => {
    expect((await validarJwt(await signed(), c, "access")).sub).toBe("person1");
    for (const change of [{ client_id: "wrong" }, { iss: "https://evil.test" }, { exp: 0 }, { "cognito:groups": [] }])
      await expect(validarJwt(await signed(change), c, "access")).rejects.toThrow();
    const token = await signed();
    const parts = token.split("."); parts[1] = base64(new TextEncoder().encode(JSON.stringify({ sub: "attacker" })));
    await expect(validarJwt(parts.join("."), c, "access")).rejects.toThrow();
    await expect(validarJwt(await signed({ token_use: "id", aud: c.clientId, nonce: "wrong" }), c, "id", "expected")).rejects.toThrow();
  });
  it("consumes failed callbacks before network and rejects replay", async () => {
    sessionStorage.setItem("dogmode.auth.transaction", JSON.stringify({ state: "expected", nonce: "n", verifier: "v", created: Date.now(), config: c }));
    await expect(concluirLogin("?code=x&state=wrong")).rejects.toThrow();
    expect(sessionStorage.getItem("dogmode.auth.transaction")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    await expect(concluirLogin("?code=x&state=expected")).rejects.toThrow();
  });
  it("exchanges a valid code using the original verifier and restores a verified token", async () => {
    const access = await signed(), id = await signed({ token_use: "id", aud: c.clientId, nonce: "n" });
    const fallback = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (String(url).endsWith("/oauth2/token")) {
        expect(String(init?.body)).toContain("code_verifier=original-verifier");
        return Response.json({ token_type: "Bearer", access_token: access, id_token: id, refresh_token: "test-refresh" });
      }
      return fallback(url, init);
    });
    sessionStorage.setItem("dogmode.auth.transaction", JSON.stringify({ state: "s", nonce: "n", verifier: "original-verifier", created: Date.now(), config: c }));
    await concluirLogin("?code=valid&state=s");
    expect(await obterToken()).toBe(access);
    await expect(concluirLogin("?code=valid&state=s")).rejects.toThrow();
  });
  it("coalesces refresh and clears the session after refresh rejection", async () => {
    const expired = await signed({ exp: 0 }), fresh = await signed();
    sessionStorage.setItem("dogmode.auth.session", JSON.stringify({ config: c, access: expired, refresh: "refresh", sub: "person1", deadline: Date.now() + 100_000 }));
    const fallback = vi.mocked(fetch).getMockImplementation()!;
    let calls = 0;
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (String(url).endsWith("/oauth2/token")) { calls++; return Response.json({ token_type: "Bearer", access_token: fresh }); }
      return fallback(url, init);
    });
    expect(await Promise.all([obterToken(), obterToken()])).toEqual([fresh, fresh]);
    expect(calls).toBe(1);
    sessionStorage.setItem("dogmode.auth.session", JSON.stringify({ config: c, access: expired, refresh: "revoked", sub: "person1", deadline: Date.now() + 100_000 }));
    vi.mocked(fetch).mockResolvedValue(new Response("{}", { status: 400 }));
    expect(await obterToken()).toBeNull();
    expect(sessionStorage.getItem("dogmode.auth.session")).toBeNull();
  });
});
