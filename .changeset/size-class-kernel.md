---
"@texivora/kernel": minor
---

Page documents are version 6: elements can be hidden and can override their sizing, position, rotation, visibility, layout and appearance for the `compact`, `medium` and `expanded` size classes. `resolveNode` and `resolveDocument` apply the overrides from the app's base size class outwards, and theme token checks read overrides too. Version 4 and 5 pages read unchanged.
