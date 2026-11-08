import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { authConfig } from "@/lib/auth/config";
import { GET } from "@/app/api/auth/config/route";

vi.mock("next/server", () => ({ connection: vi.fn() }));

const configuration = {
  COGNITO_ISSUER: "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_TestPool",
  COGNITO_CLIENT_ID: "testclient123",
  COGNITO_LOGIN_URL: "https://test.auth.us-east-1.amazoncognito.com",
  FRONTEND_PUBLIC_URL: "https://app.example.com",
};

beforeEach(() => {
  for (const [key, value] of Object.entries(configuration)) vi.stubEnv(key, value);
});
afterEach(() => vi.unstubAllEnvs());

describe("public authentication configuration", () => {
  it("exposes only public values and forbids caching", async () => {
    vi.stubEnv("INTERNAL_SERVICE_TOKEN", "private-internal-value");
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      issuer: configuration.COGNITO_ISSUER,
      clientId: configuration.COGNITO_CLIENT_ID,
      loginUrl: configuration.COGNITO_LOGIN_URL,
      appOrigin: configuration.FRONTEND_PUBLIC_URL,
    });
  });

  it("leaves unconfigured local development available", async () => {
    for (const key of Object.keys(configuration)) vi.stubEnv(key, "");
    expect(authConfig()).toBeNull();
    expect(await (await GET()).json()).toBeNull();
  });

  it.each([
    ["COGNITO_CLIENT_ID", ""],
    ["COGNITO_ISSUER", "https://untrusted.example.com/pool"],
    ["COGNITO_ISSUER", "https://cognito-idp.us-east-1.amazonaws.com/us-west-2_Test"],
    ["COGNITO_LOGIN_URL", "https://test.auth.us-east-1.amazoncognito.com.attacker.example"],
    ["COGNITO_LOGIN_URL", "https://user:password@test.auth.us-east-1.amazoncognito.com"],
    ["FRONTEND_PUBLIC_URL", "http://app.example.com"],
    ["FRONTEND_PUBLIC_URL", "https://app.example.com/callback?next=evil"],
    ["FRONTEND_PUBLIC_URL", "not-a-url"],
  ])("fails closed for invalid %s", async (key, value) => {
    vi.stubEnv(key, value);
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain(value || "private-internal-value");
  });

  it.each(["http://localhost:3000", "http://127.0.0.1:3000"])("allows explicit loopback development at %s", (origin) => {
    vi.stubEnv("FRONTEND_PUBLIC_URL", origin);
    expect(authConfig()?.appOrigin).toBe(origin);
  });
});
