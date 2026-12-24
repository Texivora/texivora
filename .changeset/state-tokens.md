---
"@texivora/studio": patch
"@texivora/backend": patch
"@texivora/kernel": patch
---

Count the theme tokens that only an element's states use. Deleting such a token is now refused with the pages that use it, and **Detach missing tokens** also clears them from states and size classes.
