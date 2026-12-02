# Observability, events and changesets

Observability is foundational before plugins. Separate durable audit records (who changed what), application/API/plugin/workflow/AI/deployment/security logs, traces (how execution happened), and business events (what happened). Use structured logs and OpenTelemetry conventions where practical. Scope-aware views and retention, redaction, correlation, pagination and export policies. Audit records append-only through normal operations; restrict access and retention deletion. Do not promise tamper-proof storage without design/testing.

## Implemented Stage 1 logging foundation

Cloudflare invocation logs and traces stay off for Studio because they record request URLs, and invitation URLs contain a secret token.

Proper logging is an early implementation requirement. `packages/backend/src/logging/logger.ts` defines a structured JSON contract with timestamp, severity, stable operation name, server-generated execution ID, duration in milliseconds, completion/failure outcome, status and safe error code. Server functions, authentication HTTP requests and workspace-image HTTP requests use shared request boundaries. Successful mutations use the same execution ID in their transactional audit record, and responses expose it through `x-execution-id`. Server-function status values describe the logical operation outcome; their transport may encode an error in a successful HTTP envelope. HTTP-route status values match the returned response.

Operation names and diagnostic event categories are explicit. The logger accepts no generic payload or arbitrary metadata object and never serializes errors, stacks, SQL, credentials, tokens, cookies, email addresses, names, files or provider responses. Domain errors retain their safe code and status; unknown faults use `internal_error`. Invalid server-function inputs get a safe `invalid_input` event without schema inputs or issue values. Better Auth diagnostic messages are replaced by a fixed event category, and failed email delivery or object cleanup emits a separate correlated diagnostic. Unit tests exercise field allowlisting, redaction, severity routing and level filtering.

Set `LOG_LEVEL` in Wrangler configuration to `debug`, `info`, `warn` or `error`, and regenerate binding types after configuration changes. The default is `info`; lower-severity records are filtered. Local logs appear in the dev-server console. The configured Workers observability integration can collect the same JSON after deployment; no external logging service has been provisioned. Audit remains durable PostgreSQL data with separate access controls, rather than being replaced by console output.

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
