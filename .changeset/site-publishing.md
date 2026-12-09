---
"@texivora/database": minor
"@texivora/kernel": minor
"@texivora/backend": minor
"@texivora/page-renderer": minor
"@texivora/studio": patch
---

Add site publishing operations. Migration `0009` adds page and site slugs, a live release pointer and `project_releases`. `renderSite` renders every saved page, its stylesheet and a 404 page, and the backend's `project.publish`, `project.unpublish` and `project_releases.list` store releases in the optional `SITES` R2 bucket, which Studio binds locally.
