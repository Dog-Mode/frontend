/**
 * Server-side configuration, read from the process environment at request time (never inlined at
 * build), so one image serves mock and API modes. Only non-secret values reach the browser.
 */

export type ModoDados = "mock" | "api";

export interface ConfigPublica {
  modo: ModoDados;
  testePdmLocal?: boolean;
}

/** FRONTEND_DATA_MODE: "mock" (default) or "api". Anything else falls back to mock, loudly. */
export function modoDados(): ModoDados {
  const valor = (process.env.FRONTEND_DATA_MODE ?? "mock").trim().toLowerCase();
  if (valor === "api") return "api";
  if (valor !== "mock") console.warn(`FRONTEND_DATA_MODE=${valor} is not "mock" or "api"; using mock`);
  return "mock";
}

/** GATEWAY_URL: base URL of the DogMode gateway, e.g. http://gateway:8080. Empty disables the proxy. */
export function urlGateway(): string | null {
  const valor = (process.env.GATEWAY_URL ?? "").trim().replace(/\/+$/, "");
  return valor || null;
}

/**
 * SANEAMENTO_URL: base URL of the saneamento-service HTTP API, e.g. http://127.0.0.1:8000. Read by the
 * /api/saneamento proxy; empty answers 503, and the cleansing screen says how to configure it.
 */
export function urlSaneamento(): string | null {
  const valor = (process.env.SANEAMENTO_URL ?? "").trim().replace(/\/+$/, "");
  return valor || null;
}

export function configPublica(): ConfigPublica {
  return testePdmLocal() ? { modo: "api", testePdmLocal: true } : { modo: modoDados() };
}

/** Explicit development-only, loopback-only read preview; never enabled in production. */
export function testePdmLocal(): { url: string; token: string } | null {
  if (process.env.NODE_ENV !== "development" || process.env.PDM_LOCAL_TEST !== "1") return null;
  const token = process.env.PDM_LOCAL_TEST_TOKEN;
  try {
    const url = new URL(process.env.PDM_LOCAL_TEST_URL ?? "");
    if (url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname) &&
        !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash && token)
      return { url: url.origin, token };
  } catch { console.warn("Local PDM preview configuration is invalid"); }
  return null;
}
