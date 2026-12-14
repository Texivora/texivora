---
"@texivora/kernel": minor
"@texivora/page-renderer": minor
"@texivora/backend": patch
"@texivora/studio": patch
---

Pages can now refer to project theme tokens. The kernel defines the project theme (colors with light and dark values, spacing, radii and text styles), the starter theme every project will start with, and a randomizer that rerolls the starter tokens into a new palette, roundness and font pairing while keeping text readable. Page documents move to version 5, which adds token references and letter spacing; version 4 pages read unchanged. The page renderer publishes theme colors as CSS custom properties in `_site/theme.css`, with light, dark or the visitor's color scheme, and resolves the other tokens when rendering. Releases record document version 5.
