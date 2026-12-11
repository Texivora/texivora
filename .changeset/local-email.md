---
"@texivora/backend": patch
"@texivora/studio": patch
---

Local development and browser tests no longer need Docker. Email sent locally stays in Wrangler's simulated Cloudflare email binding, viewable in its Local Explorer, instead of Mailpit. The `mailpit` delivery mode and `MAILPIT_URL` are removed.
