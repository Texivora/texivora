---
"@texivora/studio": patch
"@texivora/backend": patch
---

Log what kind of internal error a request failed with, such as `DatabaseError` or `SQLITE_BUSY`, and never its message or other private details.
