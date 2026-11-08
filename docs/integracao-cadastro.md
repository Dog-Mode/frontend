# Assisted Cadastro integration

API-mode individual registration now uses `PedidoAssistido`: a free-text request, optional text
technical sheet, fixed server pipeline, status/decision, attribute evidence, comparison and explicit
review. Mock mode and the read-only PDM preview retain the previous structured form. This does not
redesign batch approval or implement browser Cognito login.

## Behaviour

- POST `/v1/pedidos` with a stable idempotency key. A failed intake retry preserves the original
  payload/key; edits require explicitly starting another request.
- GET the same request until it finishes processing. Display the steps, decisive comparison, source
  document/location/literal excerpt and each attribute's state. No search score proves identity.
- Clarification uses POST `/respostas` on the same request, including explicit `nao_sei`. A request ID
  in sessionStorage allows reload/resume; never store tokens, approval or model output there.
- On ITEM_NOVO, review every emitted value. Corrections require a source and a new review checkbox.
  A proposed value remains visibly proposed until the explicit approved write. Missing decisive values
  block create. No analysis/polling performs a material write.
- POSSIVEL_DUPLICATA shows candidate attributes side by side. Reuse or treating it as new requires a
  justification and explicit action. New material creation then uses the existing validation endpoint.
- Read the persisted material after create. Never synthesize a successful record, dates or stock from
  a client form. Unknown mutation outcomes block repeat actions until refresh; server concurrency,
  duplicate and validation checks remain authoritative.
- Runtime response validation rejects malformed nested evidence/comparisons. Abort stale reads;
  preserve the request ID on connection loss/timeout. External document links allow HTTP(S) only.

All network operations use `src/lib/api/pedidos-api.ts` and the same-origin `/api/gw` proxy. The
browser never gets an internal service token or direct Cadastro URL. Production authentication is
unchanged: the existing `obterToken` still awaits F7, so no session means 401. Do not label this work
as deployed Cognito browser login.

## Reproduce the real-stack browser checks

Use Node 24 (`.nvmrc`), Rust/Cargo and Python/uv as declared by each service. Install the frontend
with `npm ci` and `npx playwright install chromium`. No new dependency was added.

Start a **fresh disposable** PostgreSQL, never an existing application database:

```powershell
docker run -d --name dogmode-browser-testdb -e POSTGRES_PASSWORD=browser-test -p 127.0.0.1:55449:5432 postgres:17-alpine
```

In `cadastro-service`, start the fixture API:

```powershell
$env:CADASTRO_TEST_DATABASE_URL='postgresql://postgres:browser-test@127.0.0.1:55449/postgres'
uv run python scripts/browser_integration.py
```

It refuses to seed nonempty materials. The PDM subset comes from the challenge fixture. Material
examples and the NCM table are explicitly validation fixtures, not an official fiscal table or a
claim of production data quality. The real owning service, PostgreSQL, Rag-Tools, decision/approval,
outbox and evidence/audit code run normally; the default model is a deterministic double, with no
API key or paid call.

In `gateway-service`, run the **test-only** gateway fixture:

```powershell
New-Item -ItemType Directory -Force ../frontend/.integration | Out-Null
$env:GATEWAY_E2E_DIR=(Resolve-Path ../frontend/.integration).Path
$env:GATEWAY_E2E_UPSTREAM='http://127.0.0.1:18088'
$env:GATEWAY_E2E_PORT='18089'
cargo test --locked browser_integration_gateway -- --ignored --nocapture
```

This uses the actual Rust auth/proxy middleware and signed ephemeral identity, with a local JWKS
fixture. Production issuer restrictions stay unchanged. The fixture exists only under `cfg(test)`,
binds loopback, refuses non-loopback Cadastro targets and writes the test identity to ignored
`.integration/gateway.json`, never stdout. End it by creating `.integration/stop`; remove that marker
before the next run. Never use this fixture to access production data.

In `frontend`, stop any server before rebuilding (Windows locks the standalone working directory):

```powershell
npm run verificar
npm run build
$env:FRONTEND_DATA_MODE='api'
$env:GATEWAY_URL='http://127.0.0.1:18089'
$env:PORT='3101'
$env:HOSTNAME='127.0.0.1'
npm run start:standalone
```

In another frontend terminal:

```powershell
npm run test:integration
```

Browser interception only adds the signed test bearer header; it does **not** mock API responses.
One negative case deliberately aborts the browser connection, then resumes real requests. Tests
exercise existing reuse, missing information, same-request complement, explicit per-value approval,
material persistence/readback and subsequent search reuse, proposed enrichment/evidence, `nao sei`,
reload/resume, transport failure, unauthorized rejection and a mobile viewport. Screenshots/traces
stay under ignored `.integration/` (isolated from the mock suite's `test-results/`); the test changes only the disposable database. A second complete
run needs a fresh DB (a material was intentionally created). An API-mode page opened manually without
the test browser's identity correctly receives 401.

The normal `npm run test:e2e` suite still runs the mock UI, separately from the integration suite.

## Explicit bounded real-Claude browser check

Prepare another fresh database (e.g. `dogmode_live` in the disposable container). Run the fixture API
with `uv run --env-file .env python scripts/browser_integration.py --claude --modelo <account-model> --porta 18090`.
This explicitly loads the local key and bounds the **entire fixture process** to three provider calls,
with retries disabled. Restart the test gateway pointing to `http://127.0.0.1:18090`; no production
auth configuration changes. Keep frontend GATEWAY_URL unchanged.

```powershell
$env:E2E_CLAUDE='1'
npm run test:integration -- claude-real.spec.ts
```

This separate case sends one incomplete fastener request through the real browser/proxy/gateway to
Claude and checks the missing decisive strength class is asked back, without material writes. The
live screenshot stays in ignored `.integration/claude-real.png`. It does not verify a real external
catalog, S3 publishing, the full challenge base, Cognito login or an AWS deployment. Never inject the
real key into the frontend, Playwright artifacts or standard unit/mock tests.

## Verification recorded on 2026-11-08

| Check | Observed result |
|---|---|
| `npm run verificar` | Typecheck/lint passed; 128 tests passed in 9 files |
| `npm run build` | Production build passed |
| `npm run test:e2e` | 16 passed; 8 opt-in screenshot cases skipped |
| `npm run test:integration` | 7 passed; the opt-in Claude case skipped |
| `E2E_CLAUDE=1 npm run test:integration -- claude-real.spec.ts` | 1 passed with the actual Claude provider |
| Gateway `cargo test --locked` | 16 passed; long-running browser fixture ignored in the default suite |

The real-stack suite verified an approved write, persisted readback and reuse by the next search.
The separate live-model case verified clarification of a missing decisive fastener attribute through
the browser. External-catalog investigation and production AWS/Cognito were not verified. The mock
mobile regression also exposed and fixed header overflow at 390 px. Browser artifacts use a separate
directory so parallel suites cannot delete each other's traces. CI runs the existing frontend
checks/mock browser suite; the disposable multi-repository integration remains an explicit local run.
