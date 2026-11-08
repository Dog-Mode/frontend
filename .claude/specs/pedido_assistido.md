# Assisted registration with native search/enrichment

## Overview
frontend#14: API mode integrates the current fixed Cadastro pipeline over existing authenticated
gateway endpoints. Mock mode and the development-only read-only PDM preview keep their existing UI.
Use existing API adapters, Field/Button components and token-only styling. No new framework/dependency.

## Requirements
- REQ-1 Free-text request and optional text attachment, not a complete-attributes prerequisite.
- REQ-2 Preserve the request ID across status refresh, clarification and explicit 'nao sei'. Stable
  submission idempotency key survives retry; no polling can create or approve a material.
- REQ-3 Show pipeline progress, decisive comparisons, attribute states and evidence per value.
- REQ-4 Proposed values require explicit review; only a user action can resolve a duplicate or create
  a material. Use returned specification and confirmed readback, not fabricated records/client dates.
- REQ-5 Validate response bodies at runtime, abort stale polls, preserve request on timeout/error,
  reset approvals when the specification changes and block writes until a complete eligible decision.
- REQ-6 Same-origin /api/gw proxy remains the only browser domain boundary; no internal token or
  identity injection added. Existing production authentication stays closed without a session.
- REQ-7 Browser tests use real HTTP, PostgreSQL, native search, deterministic LLM doubles and the
  Rust gateway's real auth/proxy in a cfg(test)-only harness with signed ephemeral test identity.
  Browser interception may add this test bearer header, never mock API responses. Production gateway
  issuer restrictions are unchanged. This is not Cognito browser login, tracked independently in F7.
- REQ-8 Verify reuse, clarification, proposed enrichment, explicit approval/new material/readback and
  subsequent reuse, source evidence, unauthorized rejection and dependency failure. Live Claude is a
  separate bounded check, not part of default credential-free tests.

## Plan review
- Existing checarDuplicidade (adaptador-api.ts) requires a fully completed form and discards the
  pending request on clarification. Add a dedicated typed pedidos port, preserve original endpoints.
- Existing batch writes automatically after ITEM_NOVO; this new assisted flow never invokes that
  method. Batch redesign is separate; do not claim this verifies automatic batch approval.
- Existing obterToken returns null; tests supply a signed identity through request headers, not a
  new bypass. Actual Cognito client/domain/login remains outside this task and must be reported.
- Backend latest decision after resolution may omit specification; keep reviewed current spec on the
  client until create, and reread after create. Do not manufacture missing server evidence.
- Async timeout can leave a live request; retain its ID and offer refresh instead of re-submitting.
- React unmount/new request must abort pending reads and ignore stale outcomes. Repeat create after
  unknown network outcome first refreshes the request to prevent duplicate intent.

## Interface
Existing POST/GET /v1/pedidos, /respostas, /resolucoes, POST /v1/materiais, GET /v1/materiais/{codigo}.
No cross-service API schema changes. Source modules: src/lib/api/pedidos-api.ts and
src/features/cadastro/PedidoAssistido.tsx. Test harness does not compile into the released gateway.

## Verification
npm run verificar, npm run build, existing npm run test:e2e mock suites and separate real-stack tests.
Run a disposable DB and scoped fixture services only; no cloud resource/deployment/migration on the
user's data. Keep credentials and generated identity/screenshots/results ignored.
