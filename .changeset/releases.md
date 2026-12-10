---
"@texivora/studio": minor
"@texivora/backend": minor
"@texivora/kernel": minor
"@texivora/sites": minor
---

Roll a site back by making an earlier release live from the publish dialog or the releases page. Rollback turns auto publish off, so the next save does not replace it.

Every release has its own address while the site is published, such as `launch-v3.texivora.app` for release #3. New site addresses cannot end in `-v` and a number; sites that already have one keep it.

The publish dialog has a fixed height and shows the five newest releases, with View all opening the project's releases page. The releases page, also linked from the project sidebar, lists every release and shows a read-only preview of each one.
