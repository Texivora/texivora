---
"@texivora/kernel": patch
"@texivora/backend": patch
---

Saving a page whose action links to a deleted page now fails with an `invalid_page_link` error that asks the owner to change or remove the link, instead of reporting lost access or a changed revision.
