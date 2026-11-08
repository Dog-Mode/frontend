import { UserManager, WebStorageStateStore, type User } from "oidc-client-ts";

import type { AuthConfig } from "./config";

type SessionClient = { manager: UserManager; config: AuthConfig };
let client: Promise<SessionClient | null> | undefined;
let refresh: Promise<User | null> | undefined;
let callback: Promise<void> | undefined;
let signingOut = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

async function sessionClient(): Promise<SessionClient | null> {
  if (typeof window === "undefined") return null;
  client ??= (async () => {
    const response = await fetch("/api/auth/config", { cache: "no-store" });
    if (!response.ok) throw new Error("Login indisponível. Tente novamente mais tarde.");
    const config: AuthConfig | null = await response.json();
    if (config === null) return null;
    if (config.appOrigin !== window.location.origin || !config.issuer || !config.clientId || !config.loginUrl) {
      throw new Error("Login indisponível neste endereço.");
    }
    const manager = new UserManager({
      authority: config.issuer,
      client_id: config.clientId,
      redirect_uri: `${config.appOrigin}/auth/callback`,
      response_type: "code",
      scope: "openid email profile",
      automaticSilentRenew: false,
      loadUserInfo: false,
      requestTimeoutInSeconds: 10,
      staleStateAgeInSeconds: 600,
      userStore: new WebStorageStateStore({ store: window.sessionStorage }),
      stateStore: new WebStorageStateStore({ store: window.sessionStorage }),
      metadata: {
        issuer: config.issuer,
        authorization_endpoint: `${config.loginUrl}/oauth2/authorize`,
        token_endpoint: `${config.loginUrl}/oauth2/token`,
        revocation_endpoint: `${config.loginUrl}/oauth2/revoke`,
      },
    });
    manager.events.addUserLoaded(notify);
    manager.events.addUserUnloaded(notify);
    manager.events.addAccessTokenExpired(notify);
    return { manager, config };
  })().catch((error: unknown) => { client = undefined; throw error; });
  return client;
}

async function storedUser(manager: UserManager): Promise<User | null> {
  try {
    const user = await manager.getUser();
    if (!user) return null;
    if (typeof user.access_token !== "string" || !user.access_token ||
        typeof user.expires_at !== "number" || !Number.isFinite(user.expires_at) ||
        !user.profile || typeof user.profile.sub !== "string") throw new Error("Invalid session");
    return user;
  } catch {
    await manager.removeUser();
    return null;
  }
}

export async function sessionStatus(): Promise<{ configured: boolean; email: string | null }> {
  const current = await sessionClient();
  const user = current ? await storedUser(current.manager) : null;
  return {
    configured: current !== null,
    email: user && !user.expired ? (typeof user.profile.email === "string" ? user.profile.email : "Usuário") : null,
  };
}

export async function login(): Promise<void> {
  const current = await sessionClient();
  if (!current) throw new Error("Login indisponível. Tente novamente mais tarde.");
  await current.manager.clearStaleState();
  await current.manager.signinRedirect({ nonce: crypto.randomUUID() });
}

export function finishLogin(url: string): Promise<void> {
  // Remove authorization codes before any asynchronous work or navigation.
  window.history.replaceState(null, "", "/auth/callback");
  callback ??= (async () => {
    const current = await sessionClient();
    if (!current) throw new Error("Login indisponível.");
    try {
      const target = new URL(url);
      if (target.origin !== current.config.appOrigin || target.pathname !== "/auth/callback") {
        throw new Error("Invalid callback URL");
      }
      await current.manager.signinRedirectCallback(url);
      if (!await storedUser(current.manager)) throw new Error("Invalid session");
    } catch {
      await current.manager.removeUser();
      throw new Error("Não foi possível confirmar o login. Entre novamente.");
    }
  })();
  return callback;
}

export async function obterToken(): Promise<string | null> {
  if (signingOut) return null;
  const current = await sessionClient();
  if (!current) return null;
  let user = await storedUser(current.manager);
  if (!user) return null;
  if ((user.expires_in ?? 0) <= 60) {
    if (!user.refresh_token) {
      await current.manager.removeUser();
      return null;
    }
    refresh ??= current.manager.signinSilent()
      .catch(async () => { await current.manager.removeUser(); return null; })
      .finally(() => { refresh = undefined; });
    user = await refresh;
  }
  return !signingOut && user && !user.expired ? user.access_token : null;
}

export async function clearSession(): Promise<void> {
  const current = await sessionClient();
  signingOut = true;
  await refresh;
  await current?.manager.removeUser();
}

export async function logout(): Promise<void> {
  const current = await sessionClient();
  if (!current) return;
  signingOut = true;
  await refresh;
  try {
    await current.manager.revokeTokens(["refresh_token"]);
  } catch {
    // Local logout must succeed even if Cognito cannot revoke the refresh token.
  } finally {
    await current.manager.removeUser();
  }
  const destination = new URL("/logout", current.config.loginUrl);
  destination.searchParams.set("client_id", current.config.clientId);
  destination.searchParams.set("logout_uri", `${current.config.appOrigin}/auth/logout`);
  window.location.assign(destination.href);
}
