export interface ConfigAuth { issuer: string; clientId: string; loginUrl: string; appOrigin: string }

/** Public runtime fields only; the issuer can never be supplied by a token. */
export function validarConfigAuth(raw: unknown): ConfigAuth {
  if (!raw || typeof raw !== "object") throw new Error("Login não configurado.");
  const c = raw as Record<string, unknown>;
  if (![c.issuer, c.clientId, c.loginUrl, c.appOrigin].every((v) => typeof v === "string" && v))
    throw new Error("Login não configurado.");
  const issuer = new URL(c.issuer as string), login = new URL(c.loginUrl as string), app = new URL(c.appOrigin as string);
  if (!/^cognito-idp\.[a-z0-9-]+\.amazonaws\.com$/.test(issuer.hostname) || issuer.protocol !== "https:" ||
      !/^\/[a-z0-9-]+_[a-zA-Z0-9]+$/.test(issuer.pathname) || issuer.search || issuer.hash || issuer.username || issuer.password ||
      !/^[a-zA-Z0-9]{1,128}$/.test(c.clientId as string) || login.protocol !== "https:" || login.pathname !== "/" ||
      login.search || login.hash || login.username || login.password ||
      (app.protocol !== "https:" && !(app.protocol === "http:" && ["localhost", "127.0.0.1"].includes(app.hostname))) ||
      app.pathname !== "/" || app.search || app.hash || app.username || app.password)
    throw new Error("Configuração de login inválida.");
  return { issuer: issuer.href.replace(/\/$/, ""), clientId: c.clientId as string, loginUrl: login.origin, appOrigin: app.origin };
}
export function configAuthServidor(): ConfigAuth | null {
  try { return validarConfigAuth({ issuer: process.env.COGNITO_ISSUER, clientId: process.env.COGNITO_APP_CLIENT_ID,
    loginUrl: process.env.COGNITO_LOGIN_URL, appOrigin: process.env.FRONTEND_ORIGIN }); } catch { return null; }
}
