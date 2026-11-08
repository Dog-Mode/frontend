export interface AuthConfig {
  issuer: string;
  clientId: string;
  loginUrl: string;
  appOrigin: string;
}

export function authConfig(): AuthConfig | null {
  const issuer = (process.env.COGNITO_ISSUER ?? "").trim();
  const clientId = (process.env.COGNITO_CLIENT_ID ?? "").trim();
  const loginUrl = (process.env.COGNITO_LOGIN_URL ?? "").trim();
  const appOrigin = (process.env.FRONTEND_PUBLIC_URL ?? "").trim();
  if (![issuer, clientId, loginUrl, appOrigin].some(Boolean)) return null;

  const region = issuer.match(/^https:\/\/cognito-idp\.([a-z0-9-]+)\.amazonaws\.com\/([a-z0-9-]+)_[A-Za-z0-9]+$/);
  if (!region || region[1] !== region[2] || !/^[a-z0-9]{1,128}$/.test(clientId)) {
    throw new Error("Invalid Cognito configuration");
  }
  const login = new URL(loginUrl);
  const app = new URL(appOrigin);
  if (login.origin !== loginUrl || login.protocol !== "https:" ||
      !login.hostname.endsWith(`.auth.${region[1]}.amazoncognito.com`) ||
      app.origin !== appOrigin ||
      !(app.protocol === "https:" ||
        (app.protocol === "http:" && ["localhost", "127.0.0.1"].includes(app.hostname)))) {
    throw new Error("Invalid authentication URLs");
  }
  return { issuer, clientId, loginUrl, appOrigin };
}
