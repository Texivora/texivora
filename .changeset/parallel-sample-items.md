---
"@texivora/studio": patch
"@texivora/backend": patch
"@texivora/database": patch
"@texivora/kernel": patch
---

Use a shared generation request budget across jobs and direct sample requests. Reserve rolling-minute and actual remaining daily quota atomically, honor shared provider reset feedback, and checkpoint quota waits without failing pending items. Stream individual completions and preserve replay safety with migrations 0031 and 0032. Remove the per-job concurrency ceiling and widen the project explorer.


Add durable pause, resume, stop and notification dismissal with migration 0033. Show a compact notification list with accessible colored status icons, standard workspace/project icons, scope filters and generic capacity-wait messaging.
