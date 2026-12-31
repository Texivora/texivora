# Observability, events and changesets

Observability is foundational before plugins. Separate durable audit records (who changed what), application/API/plugin/workflow/AI/deployment/security logs, traces (how execution happened), and business events (what happened). Use structured logs and OpenTelemetry conventions where practical. Scope-aware views and retention, redaction, correlation, pagination and export policies. Audit records append-only through normal operations; restrict access and retention deletion. Do not promise tamper-proof storage without design/testing.

## Implemented Stage 1 logging foundation

Cloudflare invocation logs and traces stay off for Studio because they record request URLs, and invitation URLs contain a secret token.

Proper logging is an early implementation requirement. `packages/backend/src/logging/logger.ts` defines a structured JSON contract with timestamp, severity, stable operation name, server-generated execution ID, duration in milliseconds, completion/failure outcome, status and safe error code. Server functions, authentication HTTP requests and workspace-image HTTP requests use shared request boundaries. Successful mutations use the same execution ID in their transactional audit record, and responses expose it through `x-execution-id`. Server-function status values describe the logical operation outcome; their transport may encode an error in a successful HTTP envelope. HTTP-route status values match the returned response.

Operation names and diagnostic event categories are explicit. The logger accepts no generic payload or arbitrary metadata object and never serializes errors, stacks, SQL, credentials, tokens, cookies, email addresses, names, files or provider responses. Domain errors retain their safe code and status; unknown faults use `internal_error` and `errorKinds`, which names the kind of the error and of its causes from a fixed list, or SQLite's result code such as `SQLITE_BUSY`; any other name is logged as `unknown`. Invalid server-function inputs get a safe `invalid_input` event without schema inputs or issue values. Better Auth diagnostic messages are replaced by a fixed event category, and failed email delivery or object cleanup emits a separate correlated diagnostic. Unit tests exercise field allowlisting, redaction, severity routing and level filtering.

Set `LOG_LEVEL` in Wrangler configuration to `debug`, `info`, `warn` or `error`, and regenerate binding types after configuration changes. The default is `info`; lower-severity records are filtered. Local logs appear in the dev-server console. The configured Workers observability integration can collect the same JSON after deployment; no external logging service has been provisioned. Audit remains durable D1 data with append-only triggers and server-side authorization, rather than being replaced by console output. The Worker binding remains trusted.

## Stage 1 recovery and retention

Production uses `texivora-studio` D1 and `texivora-workspace-images` R2; alpha uses separate resources ending in `-alpha`. Local bindings remain simulated. Both remote R2 buckets were inspected on 2026-12-03: their only lifecycle rule aborts incomplete multipart uploads after seven days. It does not expire completed objects or provide backups. No lifecycle rule was changed during closeout.

Workspace deletion retains database records, audit history and private workspace images while revoking access. Explicit image replacement/removal deletes the old object after its pointer mutation commits; cleanup is best effort. Closed feedback issues permanently delete their attachments through the webhook. These are different retention behaviors: an R2 lifecycle rule must not silently erase retained workspace images or live application icons. There is no general permanent-erasure or automatic retention-deletion service. Auth limiter buckets expire after their fixed window and are purged in batches of up to 100 during subsequent limiter traffic; idle expired rows can remain stored.

Manual object recovery requires a copy saved before deletion. Record the environment, bucket, exact key, content type and SHA-256 hash with that copy. From `apps/studio`, download with `pnpm exec wrangler r2 object get <bucket>/<key> --file <backup-file> --remote --env production`. Restore with `pnpm exec wrangler r2 object put <bucket>/<key> --file <backup-file> --content-type <content-type> --remote --env production`, then download to a different file and compare SHA-256 hashes. Preserve the original key so an existing D1 pointer still resolves. Before restoring a real image, inspect the current pointer and object: do not overwrite a newer image or restore intentionally erased feedback. Saved copies require restricted access because they bypass normal application authorization.

The 2026-12-03 rehearsal used only a disposable `recovery-check/` object, verified absence after deletion and byte-for-byte restoration, then removed it. It did not restore D1 or existing images. D1 recovery by bookmark was exercised previously in alpha; D1 rollback does not restore R2 objects removed after that bookmark. Coordinate database pointers and object copies during incident recovery. No automated object backup, backup schedule, recovery-point objective or recovery-time objective is currently implemented; the rehearsal must not be described as establishing them.

Production log access, retention, sampling, alerting and trace correlation still need deployment validation. Cross-service propagation, a log/audit viewer, a complete OpenTelemetry pipeline, queues and event/outbox delivery remain later work. The broader execution contract below is a target, not a claim that all its fields are already implemented.

```ts
interface ExecutionContext {
  executionId: string;
  traceId: string;
  parentExecutionId?: string;
  scope: Scope;
  actor: {
    type: 'user' | 'agent' | 'application' | 'system';
    id: string;
    initiatedBy?: string;
  };
  source: 'ui' | 'api' | 'ai' | 'workflow' | 'webhook' | 'system';
  pluginId?: string;
  changesetId?: string;
}
```

Propagate correlation through jobs, events and external calls. Audit mutations with safe before/after diff, actor, scope, outcome and timestamp. Do not log secrets or raw sensitive content. Events use stable IDs, versioned schemas, scope and idempotency keys; transactional outbox for durable publication, retry/backoff/dead-letter, consumer deduplication. Workflows subscribe to triggers and invoke authorized actions under explicit service identity; record run/step status, retries and failures. No assumption of exactly-once delivery.

## Published sites

Published sites live on `*.texivora.app`, a separate domain from Studio (`studio.texivora.com`), and are served by the `texivora-sites` Worker in `apps/sites`. Release files are stored in the `texivora-sites` R2 bucket under `sites/<projectId>/<releaseId>/`, and what a release with live data was made from under `release-sources/<projectId>/<releaseId>/`, which is never served, and D1 records each release and each project's live release. CI deploys Studio, then the sites Worker, then the website, each when a change reaches it; the sites Worker's deploy applies pending migrations first, and its smoke test checks that an address no site can have returns 404.

Production publishing is on: Studio's production configuration has the `SITES` bucket binding and `SITES_URL`. A Studio without them, such as alpha, says under Publish that publishing is unavailable, and the operations that read or write release files fail with a configuration error: publishing, ZIP export and release previews. Listing releases, unpublishing and changing auto publish only use D1 and keep working, so an owner can always take a site down. Production was set up with these steps, in this order, which also rebuild it in another account; each needs authorization:

1. Add the `texivora.app` zone to the Cloudflare account, with a proxied wildcard `*` DNS record (such as `AAAA` to `100::`, since the Worker route answers every request), and turn on Always Use HTTPS so `http://` addresses redirect instead of serving pages without TLS.
2. Create the `texivora-sites` R2 bucket. Leave it private; only the two Workers read or write it. The sites Worker also has the binding `FILES` to `texivora-workspace-images`, for the files that people put on a site.
3. Check that production D1 has no pending migrations (`wrangler d1 migrations list texivora-studio --env production --remote` in `apps/studio`). Deploys apply them, and the sites Worker queries the release tables.
4. Deploy the sites Worker: `pnpm --filter @texivora/sites exec wrangler deploy --env production`, and check that `https://<unused-slug>.texivora.app/` returns the platform 404. CI redeploys it after changes to `apps/sites` or the packages it uses.
5. Only then, in `apps/studio/wrangler.jsonc`, add a production `SITES` binding to `texivora-sites` and `"SITES_URL": "https://{slug}.texivora.app"` to the production variables, run `pnpm --filter @texivora/studio cf:typegen`, and merge, which deploys Studio. To turn publishing off again, remove both together and merge; published sites keep being served until the sites Worker is taken down.
6. Check end to end: publish a test project, open its address, follow a page link, check that an unknown path returns the site's 404 page, then unpublish it and check that the address returns the platform 404.

Alpha has no sites resources and stays without publishing.

### Custom domains

People can connect their own domains once these steps are done. Until then Studio leaves custom domains out, and logs `site_domain.unavailable` with the names of the missing settings when an owner opens Publish or Releases. They need the Workers Paid plan, because one run of the scheduled checks can make more requests than the 50 that the free plan allows. They also need authorization, and this order. Steps 1 to 4 were done for production on 2026-12-30:

1. Check that no site already has the address `domains`: `SELECT id FROM part_targets WHERE site_slug = 'domains'` in production D1. If one has, choose another name for the record below, set it as `CUSTOM_HOSTNAMES_TARGET` in `apps/studio/wrangler.jsonc`, and reserve it in `packages/kernel/src/sites.ts`.
2. In the `texivora.app` zone, turn on Cloudflare for SaaS under **SSL/TLS** → **Custom Hostnames**. The first 100 domains are included and each further one costs $0.10; check the [current plan](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/plans/).
3. Add two proxied `AAAA` records to `100::`, named `domains` and `*.domains`. Each domain points at a name of its own under `domains`, which is how it is proven. They need no server, because the route from step 5 answers every request.
4. On the **Custom Hostnames** page, set `domains.texivora.app` as the fallback origin and wait until it is **Active**.
5. Deploy the sites Worker with the route `{ "pattern": "*/*", "zone_name": "texivora.app" }`, which is in the production `routes` of `apps/sites/wrangler.jsonc`, so that the sites Worker also answers at people's own domains. Wait until its **Deploy sites** job has passed, because the secrets below turn custom domains on at once. Cloudflare refuses this route before step 2, and then the whole deploy of the sites Worker fails.
6. Create an API token with only the permission **SSL and Certificates: Edit**, for only the `texivora.app` zone.
7. In `apps/studio`, store both values with `wrangler secret put CUSTOM_HOSTNAMES_ZONE_ID --env production` and `wrangler secret put CUSTOM_HOSTNAMES_API_TOKEN --env production`. Each asks for its value, so that it is not kept in the shell's history. Studio offers custom domains as soon as both are there.
8. Check end to end with a domain you own whose DNS is not on Cloudflare: publish a test project, add the domain, and create the one record that Studio shows. Studio looks for it every minute, so wait for the domain to say **Live** without doing anything else. Then open `https://<domain>` and check that it shows the test project's own content, because **Live** covers who owns the domain and its certificate, not the route to the Worker. Getting there also proves that Cloudflare can answer its certificate checks through the Worker. If it stays at **Connecting**, look at the hostname's certificate status on the **Custom Hostnames** page, and in Studio's logs for `site_domain.check_failed`.
9. Do the same with a domain whose DNS is on Cloudflare, once with the CNAME record set to **DNS only** and once proxied. Cloudflare hides a proxied record, so that one also needs the TXT record under **Added it, but it isn’t found?**. These take another way to the Worker, so open the site again after each change.
10. Remove the domain, and check that its hostname is gone from the **Custom Hostnames** page within a few minutes.

To stop offering custom domains, delete the token's secret. Domains that are connected keep being served, but nothing checks them, connects new ones or removes old ones until it is back.

Retention: a release is never changed after it is written. Publishing again adds a release and moves the live pointer, and unpublishing clears the pointer and turns auto publish off. Neither deletes release files, so every release stays stored and can still be downloaded by its owners. The releases page lists the newest 500; an older release can still be exported through the authenticated export operation by its ID until the releases page pages through history. A publish that fails after uploading leaves unreferenced files behind. There is no cleanup job or lifecycle rule for the bucket yet; add one before storage grows, and never let it delete a release that D1 still references.

Recovery: publishing again always renders the latest saved pages, so it cannot undo a bad edit; revert and save the affected pages first, or make an older release live. An owner rolls a site back by making an older release live from the releases page. This moves the live pointer, turns auto publish off and is audited as `project.release_restored`; every earlier release also stays reachable at its version address, `<slug>-v<n>`, while the site is published; the live release's version address redirects to the main address. To take a site down quickly, its owner unpublishes it, which also takes down its version addresses. D1 bookmark recovery restores release rows and live pointers but not R2 objects, so check that the files of the restored live releases still exist.

Logs: the sites Worker emits Workers logs with invocation logs off. It logs the error when a file cannot be read or a page cannot be rendered for a visit. Studio logs the publish, unpublish, auto publish and export operations through the structured logger, and a failed publish after a save emits the `site.auto_publish_failed` diagnostic without failing the save. A live site that could not follow a change to its data emits `site.data_update_failed`; publishing the item or the site again renders it. Publishing, unpublishing and changing auto publish are audited.

## Screenshots for agents

Studio takes them with [Browser Run](https://developers.cloudflare.com/browser-run/), Cloudflare's hosted browser, through the `BROWSER` binding in `apps/studio/wrangler.jsonc`. It needs no key and no setup in the dashboard. A Studio without the binding tells agents that screenshots are not set up.

What it costs depends on the account's Workers plan. The limits below are Cloudflare's, as of December 2026:

| Plan | Browser time                               | New browsers      | Open at once                                                  |
| ---- | ------------------------------------------ | ----------------- | ------------------------------------------------------------- |
| Free | 10 minutes a day, then none until the next | One in 20 seconds | 3                                                             |
| Paid | 10 hours a month, then $0.09 an hour       | 3 a second        | 200, with a monthly average over 10 at $2 for each one beyond |

One call opens one browser for all the sizes it asks for, and closes it when it has them. Its time counts from opening to closing. That took two to four seconds locally, so 10 minutes are at least 150 calls. When Cloudflare does not allow another browser yet, Studio waits once until it does, for at most 20 seconds. Studio's own limit is 60 calls an hour across a workspace owner's workspaces.

A failed one is logged as `screenshot.failed`, with the browser's status when it answered. Status 429 is one of the limits above, and the agent is told which. Without a status, the browser opened but did not finish in time, or the page failed in it.

## LaTeX

The `texivora-latex` Worker in `apps/latex` makes a PDF from LaTeX with TeX Live, in a [Cloudflare container](https://developers.cloudflare.com/containers/). It has no address: only a Worker with a service binding reaches it.

- **One container for each document.** It starts with the document and is destroyed after it, so there is never anything of another document to find. A user in the container would not keep two apart: with the scheduling policy `durable_object`, all that Cloudflare runs in it [has the rights of root](https://developers.cloudflare.com/containers/api/durable-object-container/#exec), and the policy `default` is deprecated.
- **Nothing in a document is trusted.** The container has no internet, no bindings and no secrets. LaTeX can't start programs, and has 90 seconds. The container ends on its own after three minutes, also if the Worker is gone.
- **Cost:** it needs the Workers Paid plan. An instance is a `standard-1`, with half a CPU, 4 GiB of memory and 8 GB of disk, and is only paid for while it runs.
- **Deploying needs Docker,** which makes the image. GitHub's machines have it. The API token has to be allowed to edit containers besides what the other Workers need.
- **Trying it on your own machine:** start Docker and run `pnpm --filter @texivora/latex dev` on macOS or Linux. Wrangler runs no containers on Windows, only in WSL with a kernel that has the `xt_socket` and `xt_TPROXY` modules. `pnpm dev` leaves it out, and Studio then says that PDFs can’t be made right now.
- **Limit:** 60 PDFs an hour across a workspace owner’s workspaces. One that fails for another reason than the document is logged as `latex.failed`.

## Changesets and versioning

Draft → validate → preview diff → approve → apply → publish/activate → history. Version application manifests, plugin installations, settings, permissions/config where appropriate; optimistic concurrency against base revision, reject stale changes. Restore creates a new audited revision. Separate configuration changesets from operational actions (payments, messages, refunds) and data migrations; compensation or forward fix may be required. Package release Changesets is separate tooling. Upgrade plans include dependency graph, grants, migrations, extension compatibility and rollback limitations. MVP: config revision history, diff, approval for sensitive changes, audit and correlation; advanced branching and staged rollout later.
