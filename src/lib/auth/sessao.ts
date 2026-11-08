/** Secretless Cognito code/PKCE. Tokens persist only for this tab; the gateway enforces access. */
import { validarConfigAuth, type ConfigAuth } from "./config";

const SESSION = "dogmode.auth.session", TRANSACTION = "dogmode.auth.transaction", TIMEOUT = 10_000;
type Claims = Record<string, unknown>;
interface Session { access: string; refresh: string; sub: string; deadline: number; config: ConfigAuth }
let refreshing: Promise<string | null> | null = null;
let generation = 0;
const keys = new Map<string, { until: number; value: unknown[] }>();
const obj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const b64 = (v: Uint8Array) => btoa(String.fromCharCode(...v)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const bytes = (s: string) => Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));

async function config(): Promise<ConfigAuth> {
  const response = await fetch("/api/auth/config", { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT) });
  if (!response.ok) throw new Error("O login ainda não foi configurado no servidor.");
  const c = validarConfigAuth(await response.json());
  if (c.appOrigin !== window.location.origin) throw new Error("Origem do login não corresponde à aplicação.");
  return c;
}
function clear() { generation++; sessionStorage.removeItem(SESSION); window.dispatchEvent(new Event("dogmode:auth")); }
export function possuiSessao(): boolean { return sessionStorage.getItem(SESSION) !== null; }

export async function validarJwt(token: string, c: ConfigAuth, kind: "id" | "access", nonce?: string): Promise<Claims> {
  if (token.length > 32_000) throw new Error("Token inválido.");
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Token inválido.");
  const header: unknown = JSON.parse(new TextDecoder().decode(bytes(parts[0])));
  const claims: unknown = JSON.parse(new TextDecoder().decode(bytes(parts[1])));
  if (!obj(header) || header.alg !== "RS256" || typeof header.kid !== "string" || !obj(claims) ||
      claims.iss !== c.issuer || claims.token_use !== kind || typeof claims.exp !== "number" ||
      claims.exp <= Date.now() / 1000 || typeof claims.iat !== "number" || claims.iat > Date.now() / 1000 + 60 ||
      typeof claims.sub !== "string" || !claims.sub ||
      (kind === "id" ? claims.aud !== c.clientId : claims.client_id !== c.clientId) ||
      (nonce !== undefined && claims.nonce !== nonce)) throw new Error("Token inválido ou vencido.");
  let available = keys.get(c.issuer);
  if (!available || available.until < Date.now() || !available.value.some((k) => obj(k) && k.kid === header.kid)) {
    const response = await fetch(`${c.issuer}/.well-known/jwks.json`, { signal: AbortSignal.timeout(TIMEOUT) });
    const data: unknown = await response.json();
    if (!response.ok || !obj(data) || !Array.isArray(data.keys) || data.keys.length > 20) throw new Error("Não foi possível verificar a sessão.");
    available = { until: Date.now() + 300_000, value: data.keys };
    keys.set(c.issuer, available);
  }
  const key = available.value.find((k: unknown) => obj(k) && k.kid === header.kid && k.kty === "RSA" && k.use === "sig");
  if (!key || !obj(key) || typeof key.n !== "string" || typeof key.e !== "string") throw new Error("Chave do token inválida.");
  const imported = await crypto.subtle.importKey("jwk", key as JsonWebKey, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  if (!await crypto.subtle.verify("RSASSA-PKCS1-v1_5", imported, bytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`)))
    throw new Error("Assinatura da sessão inválida.");
  if (kind === "access" && (!Array.isArray(claims["cognito:groups"]) || !claims["cognito:groups"].includes("User")))
    throw new Error("Usuário sem permissão. Solicite acesso à equipe de cadastro.");
  return claims;
}
async function exchange(c: ConfigAuth, body: URLSearchParams): Promise<Record<string, unknown>> {
  const response = await fetch(`${c.loginUrl}/oauth2/token`, { method: "POST", body,
    headers: { "Content-Type": "application/x-www-form-urlencoded" }, signal: AbortSignal.timeout(TIMEOUT), cache: "no-store" });
  const data: unknown = await response.json();
  if (!response.ok || !obj(data) || data.token_type !== "Bearer" || typeof data.access_token !== "string")
    throw new Error("A sessão não pôde ser obtida. Entre novamente.");
  return data;
}
function save(session: Session) {
  sessionStorage.setItem(SESSION, JSON.stringify(session)); window.dispatchEvent(new Event("dogmode:auth"));
}
export async function iniciarLogin(): Promise<void> {
  clear();
  const c = await config(), verifier = random(), state = random(), nonce = random();
  const challenge = b64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  sessionStorage.setItem(TRANSACTION, JSON.stringify({ verifier, state, nonce, created: Date.now(), config: c }));
  const url = new URL("/oauth2/authorize", c.loginUrl);
  url.search = new URLSearchParams({ response_type: "code", client_id: c.clientId, scope: "openid email profile",
    redirect_uri: `${c.appOrigin}/auth/callback`, state, nonce, code_challenge: challenge, code_challenge_method: "S256" }).toString();
  window.location.assign(url.href);
}
export async function concluirLogin(query: string): Promise<void> {
  const raw = sessionStorage.getItem(TRANSACTION);
  sessionStorage.removeItem(TRANSACTION); clear(); // Consume before any await, including errors/replay.
  const currentGeneration = generation;
  try {
    const t: unknown = raw ? JSON.parse(raw) : null, params = new URLSearchParams(query);
    if (!obj(t) || typeof t.created !== "number" || Date.now() - t.created > 600_000 || t.created > Date.now() ||
        typeof t.verifier !== "string" || typeof t.nonce !== "string" || typeof t.state !== "string" ||
        params.getAll("state").length !== 1 || params.get("state") !== t.state || params.has("error") ||
        params.getAll("code").length !== 1 || !params.get("code") || params.get("code")!.length > 8192)
      throw new Error("Retorno de login inválido ou expirado. Inicie o login novamente.");
    const c = validarConfigAuth(t.config), current = await config();
    if (JSON.stringify(c) !== JSON.stringify(current)) throw new Error("Configuração do login mudou. Entre novamente.");
    const data = await exchange(c, new URLSearchParams({ grant_type: "authorization_code", client_id: c.clientId,
      code: params.get("code")!, redirect_uri: `${c.appOrigin}/auth/callback`, code_verifier: t.verifier }));
    if (typeof data.id_token !== "string" || typeof data.refresh_token !== "string") throw new Error("Sessão incompleta.");
    const id = await validarJwt(data.id_token, c, "id", t.nonce), access = await validarJwt(data.access_token as string, c, "access");
    if (id.sub !== access.sub) throw new Error("Identidades da sessão não coincidem.");
    if (currentGeneration !== generation) throw new Error("Login interrompido.");
    save({ config: c, access: data.access_token as string, refresh: data.refresh_token, sub: access.sub as string,
      deadline: Date.now() + 86_400_000 });
  } catch (error) { if (currentGeneration === generation) clear(); throw error; }
}
export async function obterToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  if (refreshing) return refreshing;
  const raw = sessionStorage.getItem(SESSION);
  if (!raw) return null;
  const currentGeneration = generation;
  refreshing = (async () => {
    try {
      const s: unknown = JSON.parse(raw);
      if (!obj(s) || typeof s.access !== "string" || typeof s.refresh !== "string" || typeof s.sub !== "string" ||
          typeof s.deadline !== "number" || s.deadline <= Date.now()) throw new Error("Sessão vencida.");
      const c = validarConfigAuth(s.config), current = await config();
      if (JSON.stringify(c) !== JSON.stringify(current)) throw new Error("Configuração alterada.");
      const payload: unknown = JSON.parse(new TextDecoder().decode(bytes(s.access.split(".")[1] ?? "")));
      if (!obj(payload) || typeof payload.exp !== "number") throw new Error("Token inválido.");
      if (payload.exp > Date.now() / 1000 + 60) {
        const claims = await validarJwt(s.access, c, "access");
        if (claims.sub !== s.sub) throw new Error("Identidade inválida.");
        return currentGeneration === generation ? s.access : null;
      }
      const data = await exchange(c, new URLSearchParams({ grant_type: "refresh_token", client_id: c.clientId, refresh_token: s.refresh }));
      const claims = await validarJwt(data.access_token as string, c, "access");
      if (claims.sub !== s.sub) throw new Error("Identidade inválida.");
      if (currentGeneration !== generation) return null;
      save({ config: c, access: data.access_token as string, refresh: typeof data.refresh_token === "string" ? data.refresh_token : s.refresh,
        sub: s.sub, deadline: s.deadline });
      return data.access_token as string;
    } catch { if (currentGeneration === generation) clear(); return null; }
  })();
  const pending = refreshing;
  try { return await pending; } finally { if (refreshing === pending) refreshing = null; }
}
export async function sair(): Promise<void> {
  const raw = sessionStorage.getItem(SESSION);
  clear(); sessionStorage.removeItem(TRANSACTION);
  const c = await config();
  if (raw) {
    try {
      const s: unknown = JSON.parse(raw);
      if (obj(s) && typeof s.refresh === "string") await fetch(`${c.loginUrl}/oauth2/revoke`, { method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: c.clientId, token: s.refresh }), signal: AbortSignal.timeout(TIMEOUT) });
    } catch { /* Local session stays cleared even if revocation is unreachable. */ }
  }
  const url = new URL("/logout", c.loginUrl);
  url.search = new URLSearchParams({ client_id: c.clientId, logout_uri: `${c.appOrigin}/auth/logout` }).toString();
  window.location.assign(url.href);
}
