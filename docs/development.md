# Development and release instructions

## Current Stage 1 stack

Studio uses TanStack Start, React Layout, TanStack Query/DB/Form, shared shadcn UI and Better Auth. Server data lives in Cloudflare D1 through Drizzle's SQLite adapter. Private workspace images use R2. Production email uses Cloudflare's email binding when explicitly configured. Stage 1 has no plugin runtime, AI provider, Store or general workflow engine.

Keep primary page components inline in their route files, except pages rendered through a React Layout resource config, which live in a lazily loaded module beside the route's layout (such as `$projectId/-panes/`). Colocate genuine supporting components and utilities under the nearest route family using the router's excluded `-components`/`-utils` convention. Shared presentation lives in packages/ui, domain policy in packages/kernel and database schema in packages/database. Follow AGENTS.md and the repository skills before edits.

## Local setup

Use Node.js 24 or newer and the pnpm version declared in package.json. Run `pnpm install --frozen-lockfile`, `pnpm setup:local`, then `pnpm dev`. Docker is not needed. Local setup creates .dev.vars if absent and applies committed D1 migrations with explicit `--local`. It never provisions a Cloudflare account resource or migrates production.

`pnpm dev` runs both apps through [portless](https://portless.sh): Studio at https://studio.texivora.localhost and Website at https://texivora.localhost, with published sites still at `<slug>.localhost:3002`. portless (a root dev dependency, Node.js 24 or later) starts its local HTTPS proxy if needed, gives each app a free port and routes the named address to it; the first HTTPS run may ask to trust its local certificate authority. The names stay the same across restarts, so a password manager keeps one saved sign-in. Each app's name is the `portless` key in its `package.json`. In a linked Git worktree, portless adds the branch to the name, such as `https://fix-ui.studio.texivora.localhost`. Studio's Vite config passes portless's `PORTLESS_URL` to the Worker as `BETTER_AUTH_URL`, so sign-in trusts whichever address it runs at; keep `BETTER_AUTH_URL` out of `.dev.vars`, which would override it. Run without the proxy with `PORTLESS=0 pnpm dev`: Studio is then at http://localhost:3000, the address `wrangler.jsonc` gives by default, and Website at http://localhost:3001. Run one app with `pnpm --filter @texivora/studio dev` or `pnpm --filter @texivora/website dev`. Each app picks the other's address from its build mode; production uses studio.texivora.com and texivora.com. Signup, login and password reset have dedicated routes. Email verification remains disabled. Invitations and password reset links are not sent: Wrangler's simulated `send_email` binding keeps them, and its Local Explorer at https://studio.texivora.localhost/cdn-cgi/local/explorer lists them under Email. Command-line tools on Windows may not resolve `.localhost` names that browsers do; run `portless hosts sync` for them, and pass `--ssl-no-revoke` to curl, whose Windows TLS cannot check the local authority for revocation. Local D1 and R2 state persist under Studio's ignored .wrangler directory. Preserve that directory if local data/images should survive restarts; integration tests instead use isolated ephemeral Miniflare D1 databases.

## Database migrations and transition

The active schema is packages/database/src/schema.ts. `pnpm --filter @texivora/database db:generate` generates SQLite migrations under packages/database/d1-migrations; `pnpm --filter @texivora/database db:migrate` applies them locally through Wrangler. `pnpm dev` applies pending local migrations when Studio starts and again whenever a migration file appears, for example after switching branches, because the running app reads new columns immediately. Run the command yourself when Studio is not running through `pnpm dev`. In development, a request that fails unexpectedly shows its cause instead of the generic message, with a hint when the local database is missing a migration. Custom integrity-trigger migrations accompany generated schema migrations. Review constraints and triggers together. Integration tests apply both kinds to the real local D1 runtime, not a mocked SQL implementation.

The 2026-12-02 Cloudflare-native decision supersedes PostgreSQL. packages/database/migrations and permissions retain historical PostgreSQL SQL for reference; they are not executed by current commands. The old Docker Compose file was removed on 2026-12-11; a `postgres-data` volume created by it stays in Docker until removed by hand. Existing PostgreSQL accounts, sessions and resources are not automatically imported into D1. The new D1 instance starts empty: sign up locally or arrange a separately reviewed data import. Existing .dev.vars is preserved, including any now-unused DATABASE_URL. No migration or credential provisioning touches production.

D1 has no PostgreSQL roles/RLS or interactive transactions. Server-only binding access is trusted; each read scopes authenticated identity, while business mutations put an authorization assertion and all writes/audit into one atomic D1 batch. Audit and scope-integrity triggers provide additional write checks. See [security](security.md#stage-1-d1-security-boundary). Rolling back to PostgreSQL code requires its original database; pointing old code at D1 is unsupported.

## Verification

Run `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, `pnpm build` and `pnpm test:e2e`. Install browser binaries first with `pnpm exec playwright install chromium`. The integration suite uses Miniflare pinned to the version used by Wrangler so its workerd supports the same compatibility date; Miniflare's exported V4 options converter adapts its documented legacy test configuration to the installed API. Tests cover authorization, atomic rollback, redemption/deletion races, audit immutability, fixed-window rate limits and SQLite sessions. Browser acceptance covers the owner/client UI and invitation email.

## Browser-test runtime

Use `pnpm test:e2e` (optionally with `--project=studio`, a spec path or `--grep`) rather than invoking Playwright directly. The runner builds both apps for localhost:3100/3101, creates a fresh temporary Worker configuration, test secret and D1/R2 state, applies local migrations and starts built Workers through Wrangler. It never reuses the development servers on 3000/3001 or their persisted data. Tests read the invitation email Studio sent from the Local Explorer's sent-email API and select it by each test's unique recipient. Tests run on two Playwright workers (`BROWSER_WORKERS` changes the count; use it rather than `--workers`). Each worker gets its own Studio, website and sites servers and database, ten ports apart from localhost:3100, so a worker's tests run one at a time against servers no other worker uses. The temporary Worker state is removed after the run. A busy test port is an error rather than permission to attach to an unknown server.

Local runs rebuild to avoid stale assets. CI reuses build artifacts from the Checks job and builds a missing app when a test-only change produced no artifact. `VITE_STUDIO_URL` and `VITE_WEBSITE_URL` override cross-app links in these validation builds; normal development/production defaults remain unchanged. Deployment builds do not set the test origins.

Feature tests seed password accounts and signed sessions directly into the disposable local database; normal server authentication, expiry, ownership and grants still apply. Signup-form, login and rate-limit scenarios use the real auth endpoints. Feature setup therefore cannot exhaust the signup limiter. Browser flows run serially because auth scenarios deliberately share a local client bucket. Authorization/race integration tests retain their own coverage. There are no automatic browser retries. Scope tests check access to the protected resource, not the global absence of actions a user can legitimately use in their own workspace.

On failure, inspect `playwright-report` for the HTML report and `test-results` for screenshots, traces and local Worker logs. CI uploads both directories for seven days. Server logs and test data belong to that run; no application/development secrets are copied into test configurations. Keep production credentials out of browser-test configuration.

## Pipelines

`scripts/affected.mjs` decides what runs. One checks job shares dependency setup across formatting, release-policy checks and affected-package validation. `scripts/ci.mjs check` runs typechecks, unit/integration tests and distinct builds for changed packages and their dependents; a build identical to its package's typecheck command is not run twice. Documentation-only changes retain formatting and release-policy checks. Lockfile, shared config and `ci.yml` changes run all affected validation; other workflow files retain formatting and release checks.

One browser job installs Chromium once then runs every affected Playwright project serially against isolated built Workers. It reuses validation builds through a one-day artifact when available and builds missing apps for test-only changes. Local runs use the same runner and worker count; failure reports retain their seven-day artifact policy.

Browser tests run once per change:
- CI skips tests whose title ends in `@polish`. They cover interface details rather than security, saved data or account isolation. `pnpm test:e2e` still runs them, so run the full suite locally before opening a PR that touches Studio's interface.
- A PR stacked on another branch skips browser tests until it targets `main`. To run them earlier, start CI on its branch with `gh workflow run ci.yml --ref <branch>`.
- A merge to `main` skips them when the commit before it is `validated/main`, the merged tree is exactly the PR head, and that head has a successful `Browser tests` check. Anything else, such as a squash merge or a PR that was behind `main`, runs them again.

The `CI passed` job also posts CI failures to Discord, so a failed check does not bill a separate notification job. The notification job now covers only failed deploys and release preparation.

Main validation compares with the mutable `validated/main` tag, recorded by the release job only after successful checks and browser tests. Generated version/changelog/consumed-changeset updates can reuse that validated runtime, including in release PRs and the following main run. Package manifests may change only their version; dependency, script, source, workflow or substantive lockfile changes retain runtime checks. A missing or unreadable baseline runs full validation. Deployment eligibility is calculated separately against each `deployed/<app>` tag, so reducing validation does not suppress failed-deploy retries. The first run after introducing the validation marker performs full checks before establishing it.

Browser tests create accounts through the auth API and open forms directly, using `tests/e2e/helpers.ts`. `workspaces.spec.ts` tests the signup form and the menus that lead to those forms.

A push to main deploys affected apps after CI passes: Studio (D1 migrations first), then Website. Each deploy is smoke tested and recorded with a `deployed/<app>` tag. The next push compares each app with its tag, so a failed deploy is retried. Migrations run before the new code, so each must also work with the old code.

Deploys need the `CLOUDFLARE_API_TOKEN` secret and `CLOUDFLARE_ACCOUNT_ID` variable in GitHub. Configured CI is not a claim that a remote run has passed.

## Independent project releases

Apps and shared packages use Changesets with independent versions. All six projects start with a queued 0.1.0 release; the root package remains an unversioned orchestration project. There are no fixed or linked version groups. The projects remain private and this workflow does not publish to npm.

Run `pnpm changeset` with a feature or fix, select every affected app/package, and describe the resulting behavior. Use minor for added functionality, patch for fixes, and major for incompatible contracts. Shared packages and the deployed apps affected by them should each be selected; versions need not match. Use `pnpm changeset --empty` for documentation, tests or CI-only changes. CI checks that the PR adds a changeset and that nonempty changesets cover changed projects. An empty changeset explicitly records that no project release is needed.

After a successful main CI run, Changesets opens or updates `changeset-release/main` with generated versions, per-project CHANGELOG.md files and lockfile updates. The release PR merges itself after its CI passes. Version numbers and changelogs are generated automatically rather than edited by hand. Once that merge passes CI, the release job creates immutable tags such as `@texivora/studio@0.1.0` for released projects and publishes a GitHub release for each, with the notes from its changelog. A release that failed is retried by the next run. Existing tags are never moved. Tagging is separate from the mutable `deployed/<app>` markers; only the deployment job establishes that an app is live. Feature merges retain the existing deployment behavior, so release versions describe recorded releases rather than every intermediate deployment.

Enable **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests** in GitHub. The release job uses only GITHUB_TOKEN with contents, pull-request and workflow-dispatch permissions; no npm token or extra GitHub credential is needed. It explicitly dispatches CI on the release branch because token-created PRs do not emit pull-request workflow runs. When that CI passes, it merges the commit it tested and dispatches CI on main, which deploys and releases like a push to main. Release preparation and merging explicitly require the successful CI gate and a run that has not been cancelled; skipped browser tests do not skip these jobs. CI dispatched on any other branch never deploys. The release PR is exempt from requiring a new changeset because it consumes existing ones. To hold a release back, close its PR before its CI passes; the next CI run on main opens it again.

For local inspection, run `pnpm changeset status` or `BASE_BRANCH=<target> pnpm changeset:check` (set BASE_BRANCH using your shell). `pnpm version:packages` consumes pending changesets, formats generated project changelogs with the repository's Biome configuration and updates the lockfile; use it only on a disposable checkout when previewing a release. This removes whitespace-only lines emitted for multi-paragraph release notes before the release PR is committed. `pnpm test:releases` checks coverage rules, tag planning, actual Changesets version generation and changelog formatting in temporary repositories, including empty changesets.

## Authentication configuration

BETTER_AUTH_SECRET must be at least 32 characters. BETTER_AUTH_URL is a canonical origin: loopback or a `.localhost` name locally, HTTPS remotely. Local development takes it from portless, or `http://localhost:3000` without it. AUTH_IP_SOURCE defaults to local and ignores spoofed forwarding headers, so all local auth requests share one client bucket. Remote configuration requires AUTH_IP_SOURCE=cloudflare and trusted runtime request metadata. Never copy local auth secrets to production. Regenerate Worker types after configuration changes with `pnpm --filter @texivora/studio cf:typegen`.

Sessions use host-only, HTTP-only SameSite=Lax cookies, with Secure and a Secure prefix on HTTPS. They expire after seven days, refresh after 24 hours of activity and have a one-hour freshness window. Cookie session caching is disabled. The SQLite auth adapter does not request interactive transactions; session expiry and revocation are checked against D1. The 60-second limiter allows 120 general requests, 10 sign-ins, 20 signups, five account changes and three recovery/verification requests per endpoint/client key. A 429 includes Retry-After; rerunning a browser suite immediately can exhaust a shared local endpoint bucket. Database failure rejects the auth request.

## Feedback button

In local development (a loopback or `.localhost` BETTER_AUTH_URL), everyone signed in sees the feedback button. Anywhere else, only the signed-in user whose email equals SIGNUP_OWNER_EMAIL does. The server checks this again for every send and every stored file. Sending opens GitHub issues in the format of `.github/ISSUE_TEMPLATE/feedback.yml`; a test fails if the two differ.

To connect GitHub, create a GitHub App with only the Issues read and write permission and install it on this repository only. Convert its key with `openssl pkcs8 -topk8 -nocrypt -in app.pem -out key.pem`. Set FEEDBACK_GITHUB_REPOSITORY (owner/name), FEEDBACK_GITHUB_APP_ID, FEEDBACK_GITHUB_INSTALLATION_ID and FEEDBACK_GITHUB_PRIVATE_KEY as Worker secrets. Until all four are set, the button works but sending reports that GitHub is not connected.

Images are stored in the private WORKSPACE_IMAGES bucket under `feedback/`, with per-issue cleanup manifests under `feedback-issues/`. Configure the GitHub App webhook at `https://studio.texivora.com/api/feedback-webhook`, subscribe to Issues events, and set the same random secret (at least 32 characters) in GitHub and the Worker secret FEEDBACK_GITHUB_WEBHOOK_SECRET. The server verifies the HMAC-SHA256 signature and repository before deleting a closed issue's images and manifest. Closing for any reason deletes the images permanently; reopening does not restore them. Failed deletion returns an error and retains the manifest for redelivery from GitHub's delivery history. Webhook setup and deployment are required before cleanup is active. Unsent feedback stays in the browser's local storage.

Keep a feedback issue open until its fix PR merges. New fix PRs should include `Fixes #<n>`. After merge, the feedback auto-close task closes that issue (and only feedback-bot issues), which triggers image deletion. Do not close feedback issues when a PR is closed without merging.

## Email delivery

EMAIL_DELIVERY is disabled or cloudflare; with no setting, delivery is disabled. `cloudflare` requires an EMAIL send_email binding and EMAIL_FROM. Studio's local Wrangler configuration and the browser tests use the same `cloudflare` path as production: without `remote: true`, Wrangler simulates the binding, sends nothing and keeps each message in its Local Explorer and as a file under its temporary directory. Production uses the onboarded invitations@texivora.com sender; the alpha environment has delivery disabled. Verify current Cloudflare recipient restrictions before enabling another environment.

Provider failures are redacted and the invitation is revoked when sending fails. No silent transport fallback, durable retry queue or outbox is implemented. Validate delivery, failure/revocation and environment isolation before private alpha. Local and browser-test email stays in Wrangler's simulator; unit tests exercise the Cloudflare adapter with a fake binding.

## Images, logging and production gates

Workspace PNG/JPEG/WebP images up to 1 MiB use the private WORKSPACE_IMAGES binding with local remote access disabled. Reads and writes recheck ownership. Image-pointer changes and audit commit atomically in D1; R2 cleanup remains a separate side effect with correlated errors. No remote bucket is created by local setup.

Structured logs include safe operation outcomes, timings and execution IDs. Responses expose x-execution-id. Logs omit raw inputs, passwords, tokens, files and provider errors. LOG_LEVEL defaults to info. See [operations](operations.md) for the logging contract.

Production Studio is the Wrangler `production` environment at studio.texivora.com, with separate D1, R2, secrets and invitation-only sign-up. Website is at texivora.com. Merging to main deploys them. With DISCORD_WEBHOOK_DEPLOYS configured, CI sends one success notification listing the deployed apps, versions and current release changelog entries after every affected app has deployed, passed its smoke test and recorded its deployed commit, and release preparation has finished. When a feature merge opens or updates a version PR, apps that PR redeploys (its version bumps and their dependents) are left out and announced with their new versions by the main run after the PR merges; every other deployed app is announced immediately. Long release notes are shortened with a link to the full changelog at the deployed commit. Release tagging alone does not send this notification, and failed or skipped deployments do not either. Failed release preparation sends a failure notification; the successful deployment is still announced, without leaving any app for the version PR. To deploy by hand, with authorization:

```sh
pnpm --filter @texivora/studio deploy:production
pnpm --filter @texivora/website deploy:production
```

The sites Worker (`apps/sites`) is not deployed by CI; an operator redeploys it by hand, with authorization, after changes to it. The steps are in [published sites](operations.md#published-sites).

Locally, `pnpm dev` also starts it on port 3002 with Studio's local D1 and R2 state, so a site published in local Studio opens at `http://<slug>.localhost:3002`. Studio's `SITES_URL` variable is the public address pattern it shows owners, with `{slug}` for the site address: `http://{slug}.localhost:3002` locally and `https://{slug}.texivora.app` in production once publishing is set up. Alpha and production have none today, so its Publish dialog says publishing is unavailable. Browser tests run the sites Worker on port 3102 against the run's Studio D1 and sites bucket.

Alpha is a config only: its Worker was renamed to texivora-website. `deploy:alpha` would create it again. Before risky database work, run `wrangler d1 time-travel info DB --env production` and keep the bookmark; restore by bookmark, not timestamp.

The top-level D1 ID is a local placeholder. Production and alpha have separate remote D1 and R2 resources, configured under their Wrangler environments. Production is deployed with invitation-only signup and Cloudflare email delivery; application invitations are user-confirmed working. D1 bookmark recovery was exercised in alpha, and a disposable production R2 object was restored from a saved copy during the 2026-12-03 closeout. These rehearsals do not establish automated backups or production-wide recovery guarantees. See [closeout evidence](stage-one.md#stage-1-closeout-evidence) and [recovery and retention](operations.md#stage-1-recovery-and-retention) for measured checks and remaining limits. Package publishing and plugin releases remain deferred to their roadmap stages.

## Formatting

`pnpm format` uses Biome with two-space indentation, an 80-column line width and single quotes in JavaScript and JSX, matching the corresponding IDE Prettier preferences. Biome and Prettier use different printing algorithms, so these settings do not guarantee identical wrapping in every case. The IDE formatter selection remains unchanged. Generated files, build outputs, skill files and lockfiles remain excluded through `biome.json`.

The command retains the repository's ESLint fix pass for coding conventions. `pnpm format:check` checks Biome formatting and ESLint; `pnpm lint` and `pnpm lint:fix` run ESLint separately.

`pnpm format` also applies Biome's `organizeImports` assist to sort import sources and named imports and merge compatible duplicate imports. `pnpm format:check` rejects unsorted imports. Biome linting stays disabled in these commands; ESLint continues enforcing the repository coding rules.

`pnpm install` installs the tracked pre-commit hook through the root prepare script. Commits run lint-staged, applying the same Biome formatting/import organization and ESLint fixes to staged source files. Markdown files also receive Biome formatting, including whitespace in generated empty changesets. lint-staged preserves unstaged changes, including partially staged files, and stages formatter changes automatically.
