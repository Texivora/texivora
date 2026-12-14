---
"@texivora/database": minor
"@texivora/kernel": minor
"@texivora/backend": minor
"@texivora/studio": patch
---

Projects now store their theme. Migration `0017` gives every project the starter theme and keeps each saved theme as a revision. Owners save the theme against the revision they loaded; a save cannot delete a token a saved page still uses. Publishing renders the site with the saved theme, refuses pages that use a token the theme no longer has, and records the theme revision in the release, so the publish dialog shows a newer saved theme as a change. Saving the theme republishes sites that publish automatically.
