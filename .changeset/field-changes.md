---
"@texivora/studio": minor
"@texivora/backend": minor
"@texivora/kernel": minor
"@texivora/database": minor
---

Removing a field from a collection now retires it instead of losing its values: items keep them, and saving an item no longer drops them. The collection dialog lists removed fields, restores one with its values, or erases its values for good from every item. Changing a field's type, or removing a choice's options, converts each item's value, such as the text `12` to the number 12, and empties values that cannot be converted. Before such a change, or one that makes a field required, the dialog shows how many live values it would empty and how many items it would leave without a required value. The backend adds `collection.preview` and `collection.erase_field`.
