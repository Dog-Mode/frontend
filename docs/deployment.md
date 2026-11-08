# AWS deployment

The pipeline lives in `.github/workflows/ci.yml`. Existing Node/npm verification and Playwright flows
run without AWS credentials. A separate job builds and checks the production Docker image; deployment
requires both jobs to pass and loads that exact image artifact. Official actions are commit-pinned.
No separate Python or Bash CI/CD helpers are used.

## Runtime

Next.js 16 runs unchanged through its existing standalone Dockerfile, behind ECS Express Mode's
managed HTTPS load balancer. Infrastructure is owned by DogMode's `infra/frontend-ecs/`, tracked in
parent issue #88.

The initial deployment uses `FRONTEND_DATA_MODE=mock`, with no `GATEWAY_URL` and no application AWS
task permissions. The UI's simulated-data label and browser-session storage behavior still apply.
Browser/Cognito integration remains F7 and ready-service integration remains parent #78.

## Public repository variables

| Variable | Source |
| --- | --- |
| `AWS_REGION` | Verified deployment region (`us-east-1`) |
| `AWS_ACCOUNT_ID` | Verified team account |
| `AWS_ROLE_ARN` | Runtime stack `DeployRoleArn` output |
| `FRONTEND_STACK_NAME` | Frontend runtime CloudFormation stack |

AWS credentials are short-lived GitHub OIDC sessions; no AWS access-key secrets are stored. Normal
trust and deployment permit only this repository's main branch. First live verification can
temporarily enable exact `refs/heads/feat/frontend_ci_cd` through stack `BootstrapRef` and repository
variable `FRONTEND_BOOTSTRAP_REF`; remove both before task completion.

## Release and rollback

The workflow rejects stale queued source revisions, verifies the image's source label, publishes a
unique immutable ECR tag/digest and updates only `FrontendImageDigest`. It uses the current template
and previous values for every other parameter, refusing any change beyond the Express service.
Deployment is serialized and an active rollout is never cancelled by a newer push.

A release requires successful CloudFormation/ECS stabilization, expected active image/scaling/health
configuration, valid public HTTPS, the application page, explicit mock config and fail-closed proxy.
A failed update, rollback or wrong image fails the workflow. PR jobs never receive OIDC permission.

For rollback, use the parent infrastructure guide to redeploy a previously verified ECR digest through
an image-only CloudFormation change set. Preserve other parameters and do not update ECS directly.

## Verification and limits

The existing production image built locally on Node 24 and Next.js 16.4.5. Typecheck, lint and all
106 unit tests passed inside the build container, including the merged batch screen. Production npm
audit reported zero findings; the
full install reported eight moderate development-dependency findings. No dependency versions changed.

Container checks passed non-root execution, `/health`, `/api/config`, `/cadastro` and unconfigured
gateway 503. Idle memory was approximately 49 MiB under a 0.25 CPU/1 GiB container limit; this is not
a load test. The browser suite passed in GitHub CI; no local browser was installed for this task.

The ECS bootstrap is UPDATE_COMPLETE and public HTTPS passed health, mock config, the application
page and unconfigured gateway 503. The active image is from the checked branch revision; the app has
no AWS task role, and unrelated stacks/security-group rules matched preflight. The updated workflow's
first GitHub/OIDC deployment passed in [run 42474859680](https://github.com/Dog-Mode/frontend/actions/runs/42474859680),
deploying source `52454e35468f32b599d15580644c1aa43f760d14` with the expected digest and one healthy task.
Temporary setup trust and the GitHub variable were removed; normal deployments are main-only.
Frontend issue #12 and parent
issue #88 remain In Progress until the complete scope is verified and requested source delivery is
merged. Fargate, ALB, logs/metrics, ECR and CI artifacts consume compute/storage or traffic; no
production availability, authentication or live-backend integration is claimed by a mock release.

## Cognito authentication (F7)

Runtime variables: COGNITO_ISSUER, COGNITO_CLIENT_ID, COGNITO_LOGIN_URL, FRONTEND_PUBLIC_URL. Supply
all four; the last value is the exact origin without a trailing slash. The parent ECS template maps
these from public CloudFormation parameters. CI image updates preserve them with UsePreviousValue.
The browser client must allow `/auth/callback` and `/auth/logout` at that origin. Do not enable
public redirects until the corresponding source image is deployed. Cognito callbacks now point to these pages at the deployed HTTPS origin. Localhost callbacks
were used for initial verification and are no longer allowed by this app client.

Local F7 checks passed: 143 unit tests, typecheck, lint, production build, three Chromium protocol
tests, and a real Cognito browser round trip through the actual gateway and Saneamento. The live
test covered required password change, refresh, 200 with User, 403 without User, anonymous 401,
logout and refresh-token revocation. The disposable account was removed. A real user invitation
was sent as authorized; the user confirmed completing login, and AWS reports CONFIRMED/User.
The account email-verification flag remains unset; optional TOTP was not exercised.

### Public authentication release

User-authorized CLI/CloudFormation deployment published production source
`bc3bd4642589761ead627551953e08c95b7b352b`, ECR digest
`sha256:8620037282f65ae075024acc95ff585cad27067b6e5c2720acba212973324cce`. The exact non-root
production image passed health/config/auth-page checks and three Chromium tests at 0.25 CPU/1 GiB.
Frontend UPDATE_COMPLETE; one healthy ALB target, exact image digest and no pending task verified.
GitHub deployment trust remains main-only; no temporary exception, Git push, PR or merge was used.

A disposable Cognito account verified login/PKCE callback, reload, real refresh, logout/revocation
and forged callback rejection against the public HTTPS app. The account and credentials were
removed. Runtime auth settings are applied to frontend and gateway; public Cadastro remains mock
and domain proxies return explicit 503 until #78 configures upstreams.


The parent runtime's optional `GatewayUrl` selects API mode using private backend DNS; empty keeps
explicit mock mode. Normal image deployments preserve the parameter. Post-deploy checks verify the
actual selected mode and expect anonymous401 from the connected gateway, or unconfigured503 in
bootstrap mock mode. Runtime configuration errors show retry instead of silently loading mock data.
