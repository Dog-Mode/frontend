# Verified integration flows

Verified on 2026-11-08 through the deployed HTTPS frontend, gateway, Cadastro and Saneamento.
Browser checks used Chromium in Docker and disposable Cognito users; no invitation email was sent.

- Real hosted login, PKCE callback, refresh, logout and rejected unsolicited callbacks passed.
- The authenticated frontend loaded all 44 real PDM classes and selected existing S3 sources without uploads.
- Full cleansing processed 23,554 source records into 21,129 proposed records. The result contained
  1,803 consolidation groups, 2,425 absorbed codes and 59,880 pairs for human review. Verification
  passed; authenticated CSV downloads matched the manifest SHA256 values. Reload recovered the result.
- The run took 7m35s on the previous 1-vCPU task. This is an observation, not a runtime guarantee.
- A real in-PDM request completed extraction, material retrieval and deterministic decision. It returned
  `JA_EXISTE` after comparing 10 candidates. All six recorded pipeline stages passed; no material was created.
- A real Sonnet service request was persisted, classified as `SERVICO`, and replayed idempotently.
  Anonymous output downloads returned 401.

A separate isolated dataset exercised the four production images with real Cognito tokens and S3:
cleansing 6 → 5, explicit approval as version 1, trusted approver identity, stale approval 409,
approved material creation, durable outbox publication, consolidation as version 2 with 6 records,
selection of the current CSV for the next run, and idempotent consolidation replay all passed.
The isolated containers, network, Cognito user and client were removed. Isolated S3 evidence was retained.

The real source files and master materials were not changed by these checks. The real cleansing output
remains a proposal and was not promoted to the current base. These checks do not claim approval of the
proposed merges, ERP changes, measured financial savings, or BGE-M3 semantic PDM verification.
