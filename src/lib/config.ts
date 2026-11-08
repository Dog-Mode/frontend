/**
 * Server-side configuration, read from the process environment at request time (never inlined at
 * build), so one image serves mock and API modes. Only non-secret values reach the browser.
 */

export type ModoDados = "mock" | "api";

export interface ConfigPublica {
  modo: ModoDados;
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

export function configPublica(): ConfigPublica {
  return { modo: modoDados() };
}
