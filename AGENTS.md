<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# frontend

Web interface of the materials registration and cleansing product (Hackathon VX, Desafio 01). Domain
rules and the problem briefing live in the parent repository's `AGENTS.md` (DogMode); this file covers
only this repository.

## Owner

Miqueias (frontend built for him in this repository). The owner decides stack and conventions.

## Responsibility

The browser UI: individual registration (class search, PDM attributes, duplicate check, the three
outcomes), batch registration and cleansing screens. It owns no master data and writes nothing by
itself: every write goes to the cadastro-service through the gateway. It talks only to the gateway
(parent `rules/architecture.md`). A same-origin proxy (`/api/gw/*`) forwards to `GATEWAY_URL`, so the
browser needs no CORS while the gateway has none configured.

## Stack

Node 24 (`.nvmrc`, floor 22.12) · npm · Next.js 16 (App Router, Turbopack, standalone output) ·
React 19 · TypeScript strict · Tailwind CSS 4 with own tokens (`src/app/tokens.css`) · Radix (Dialog,
Tabs) as headless base only · Motion · Phosphor icons · openapi-typescript + openapi-fetch ·
Vitest + Testing Library · Playwright + axe.

## Commands

```bash
npm ci                     # install
npm run dev                # dev server (http://localhost:3000)
npm run build && npm start # production server
npm run verificar          # typecheck + lint + unit tests
npm run test:e2e           # Playwright flows in mock mode (starts `npm start` on :3100 if none is running)
CAPTURAS_DIR=<dir> npm run capturas   # screenshots at 1440 and 390 px, both themes
npm run api:tipos          # copy ../cadastro-service/openapi.json and regenerate src/lib/api/gerado
npm run dados:mock         # regenerate src/mocks/dados from the ETL SQLite (parent etl/)
docker build -t dogmode-frontend .
```

CI/CD: `.github/workflows/ci.yml`; AWS variables, release checks and limits are in
[`docs/deployment.md`](docs/deployment.md). PR jobs have no AWS credentials; trusted main deploys the
tested standalone image through the parent-owned ECS Express infrastructure.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `FRONTEND_DATA_MODE` | `mock` | `mock`: challenge data in the browser, nothing reaches a backend. `api`: cadastro-service through the gateway |
| `GATEWAY_URL` | empty | Gateway base URL for the `/api/gw` proxy. Empty answers 503 `GATEWAY_NAO_CONFIGURADO` |
| `PORT` | `3000` | Server port |
| `COGNITO_ISSUER` | empty | Cognito user-pool issuer, exposed through `/api/auth/config` |
| `COGNITO_CLIENT_ID` | empty | Public secretless browser client ID |
| `COGNITO_LOGIN_URL` | empty | HTTPS Cognito hosted login origin, in the issuer's region |
| `FRONTEND_PUBLIC_URL` | empty | Exact application origin, no trailing slash; HTTPS except loopback development |

The runtime data-config endpoint must explicitly select api or mock; unavailable/malformed configuration
shows a retryable error and never selects mock implicitly.

Read at request time by `src/lib/config.ts` (never inlined at build), so one image serves both modes.
Both proxies use GATEWAY_URL; Saneamento requires the same User session, including downloads. No secret lives here: the user's bearer token comes from the shared Cognito session (F7).
The public auth configuration endpoint returns null when all four auth values are absent and 503
for partial/invalid values. The session uses oidc-client-ts 3.5.0, code/PKCE and explicit nonce.
Tokens stay in per-tab sessionStorage; concurrent refreshes are shared. The gateway authorizes users,
not browser profile claims. Logout clears local state even when remote refresh-token revocation fails.

## Conventions

- User-facing text in Portuguese; identifiers in English, except domain terms that keep their
  Portuguese names (`pedido`, `material`, `classe`, `atributo`, `checagem`), as in the cadastro-service.
  Comments explain *why*, in English.
- Network access only through the ports in `src/lib/api/tipos.ts` (`usePortas()`); components never call
  `fetch`. Both adapters return the same types.
- Colours, type, radius and motion only through tokens. Monospace only for data that is code. Every
  state shown with icon and text, never colour alone. Animate `transform`/`opacity` only; Motion runs
  with `reducedMotion="user"`.
- Mock data comes from the challenge files, with the source recorded in each JSON (`fonte`). Never
  invent generic data.
- Domain rules mirror the cadastro-service: applicability table (`src/lib/pdm/aplicabilidade.ts`),
  decisive attributes, DECIDE outcomes. A change there is checked against the service code.

## Contracts

- Consumes the cadastro-service OpenAPI (`openapi/cadastro-service.openapi.json`, source commit in
  `openapi/cadastro-service.commit`). Its response bodies are untyped in that OpenAPI, so
  `src/lib/api/respostas-cadastro.ts` transcribes and validates them at runtime.
- Own HTTP surface: [`docs/api.md`](docs/api.md) (`/health`, `/api/config`, `/api/gw/*`, `/api/saneamento/*`).
- API-mode PDM schema and class search consume authenticated `/v1/pdm` and `/v1/pdm/classes`
  through the gateway. Batch upload remains a mock. PDM failures never fall back to mock data.
- Cleansing (`/saneamento`) consumes the saneamento-service HTTP API in both data modes through
  `/api/saneamento/*` (port `saneamento`, `src/lib/api/saneamento-api.ts`, which validates bodies at
  runtime). There is no cleansing mock, so no result is ever invented.

## Data

None. Mock-mode writes live in browser memory for the session.
