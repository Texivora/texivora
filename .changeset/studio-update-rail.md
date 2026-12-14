---
"@texivora/studio": minor
"@texivora/ui": minor
---

When a newer Studio is deployed, a download icon appears in the side rail instead of a toast that never closes. Hovering or focusing it shows the new version and what changed since the running one, and clicking it refreshes, asking first when pages have unsaved changes. `/api/version` lists those changes when given the running version as `since`. **Back to website** moves from the foot of the side rail into the account menu. `@texivora/ui` adds a `HoverCard` component.
