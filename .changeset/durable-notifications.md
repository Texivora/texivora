---
"@texivora/studio": minor
"@texivora/backend": minor
"@texivora/database": minor
"@texivora/ui": patch
---

Persist AI sample jobs and notification progress on the server, execute batches with Cloudflare Workflows and retry pending dispatches from a scheduled outbox. Close the dialog immediately, show a toast and expose durable progress from the global notification bell. Refresh the active development collection as rows arrive; accepted jobs survive navigation, reloads and closing Studio. Add migration 0030 and Workflow bindings for Studio environments.

Organize project navigation as independently collapsible app, Backend and Resources explorer groups, with search, Pages, Components, collections and a pinned Add to project action. Preserve collapse choices per project.
