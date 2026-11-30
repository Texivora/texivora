# Observability, events and changesets

Observability is foundational before plugins. Separate durable audit records (who changed what), application/API/plugin/workflow/AI/deployment/security logs, traces (how execution happened), and business events (what happened). Use structured logs and OpenTelemetry conventions where practical. Scope-aware views and retention, redaction, correlation, pagination and export policies. Audit records append-only through normal operations; restrict access and retention deletion. Do not promise tamper-proof storage without design/testing.

```ts
interface ExecutionContext {
  executionId: string;
  traceId: string;
  parentExecutionId?: string;
  scope: Scope;
  actor: { type: 'user' | 'agent' | 'application' | 'system'; id: string; initiatedBy?: string };
  source: 'ui' | 'api' | 'ai' | 'workflow' | 'webhook' | 'system';
  pluginId?: string;
  changesetId?: string;
}
```

Propagate correlation through jobs, events and external calls. Audit mutations with safe before/after diff, actor, scope, outcome and timestamp. Do not log secrets or raw sensitive content. Events use stable IDs, versioned schemas, scope and idempotency keys; transactional outbox for durable publication, retry/backoff/dead-letter, consumer deduplication. Workflows subscribe to triggers and invoke authorized actions under explicit service identity; record run/step status, retries and failures. No assumption of exactly-once delivery.

## Changesets and versioning

Draft → validate → preview diff → approve → apply → publish/activate → history. Version application manifests, plugin installations, settings, permissions/config where appropriate; optimistic concurrency against base revision, reject stale changes. Restore creates a new audited revision. Separate configuration changesets from operational actions (payments, messages, refunds) and data migrations; compensation or forward fix may be required. Package release Changesets is separate tooling. Upgrade plans include dependency graph, grants, migrations, extension compatibility and rollback limitations. MVP: config revision history, diff, approval for sensitive changes, audit and correlation; advanced branching and staged rollout later.
