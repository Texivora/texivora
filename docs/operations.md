# Observability, events and changesets

Observability is foundational before plugins. Separate durable audit records (who changed what), application/API/plugin/workflow/AI/deployment/security logs, traces (how execution happened), and business events (what happened). Use structured logs and OpenTelemetry conventions where practical. Scope-aware views and retention, redaction, correlation, pagination and export policies. Audit records append-only through normal operations; restrict access and retention deletion. Do not promise tamper-proof storage without design/testing.

## Implemented Stage 1 logging foundation

Cloudflare invocation logs and traces stay off for Studio because they record request URLs, and invitation URLs contain a secret token.

Proper logging is an early implementation requirement. `packages/backend/src/logging/logger.ts` defines a structured JSON contract with timestamp, severity, stable operation name, server-generated execution ID, duration in milliseconds, completion/failure outcome, status and safe error code. Server functions, authentication HTTP requests and workspace-image HTTP requests use shared request boundaries. Successful mutations use the same execution ID in their transactional audit record, and responses expose it through `x-execution-id`. Server-function status values describe the logical operation outcome; their transport may encode an error in a successful HTTP envelope. HTTP-route status values match the returned response.

Operation names and diagnostic event categories are explicit. The logger accepts no generic payload or arbitrary metadata object and never serializes errors, stacks, SQL, credentials, tokens, cookies, email addresses, names, files or provider responses. Domain errors retain their safe code and status; unknown faults use `internal_error`. Invalid server-function inputs get a safe `invalid_input` event without schema inputs or issue values. Better Auth diagnostic messages are replaced by a fixed event category, and failed email delivery or object cleanup emits a separate correlated diagnostic. Unit tests exercise field allowlisting, redaction, severity routing and level filtering.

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

## Changesets and versioning

Draft → validate → preview diff → approve → apply → publish/activate → history. Version application manifests, plugin installations, settings, permissions/config where appropriate; optimistic concurrency against base revision, reject stale changes. Restore creates a new audited revision. Separate configuration changesets from operational actions (payments, messages, refunds) and data migrations; compensation or forward fix may be required. Package release Changesets is separate tooling. Upgrade plans include dependency graph, grants, migrations, extension compatibility and rollback limitations. MVP: config revision history, diff, approval for sensitive changes, audit and correlation; advanced branching and staged rollout later.
