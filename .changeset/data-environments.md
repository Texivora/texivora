---
"@texivora/studio": minor
"@texivora/backend": minor
"@texivora/kernel": minor
"@texivora/database": minor
---

Keep development data apart from live data. Every collection item now belongs to development data, which owners and designers design with, or live data, the real content published sites show; existing items are live. A new collection starts its development data with three sample items made from its fields. The Data screen's new Live and Development switch shows one or the other to owners and designers, while editors and viewers see live data only. In development, **Fill** adds more samples or replaces the development data with copies of the live items' drafts, and nothing is published. The new `collection_items.sample` and `collection_items.copy` operations need the `design` permission, as reading or writing development data does; publishing takes live items only.
