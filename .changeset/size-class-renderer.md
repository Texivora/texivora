---
"@texivora/page-renderer": minor
"@texivora/backend": patch
---

Published pages adapt to size classes. Elements that differ by size class get one rule per class inside a media query for that class's widths, hidden elements take no space, and a page that adapts uses the device's width on phones. Pages without overrides render as before. The renderer version is now 8.
