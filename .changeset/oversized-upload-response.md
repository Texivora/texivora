---
"@texivora/backend": patch
"@texivora/studio": patch
---

Reject oversized image uploads with the intended 413 response without explicitly cancelling the inbound HTTP transport. Preserve bounded reads and cancellation of oversized remote downloads.
