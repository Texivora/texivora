---
"@texivora/studio": patch
"@texivora/ui": minor
---

Studio's presentational components are now composed at their call sites from small primitives that take children and native props, instead of templates configured by custom props. `ColorInput` in `@texivora/ui` is now a family of parts (`ColorInput`, `ColorInputTrigger`, `ColorInputSwatch`, `ColorInputValue`, `ColorInputContent` and `ColorInputTitle`), and a `SegmentedControl` (a radio group drawn as joined buttons) is added. Text alignment in the inspector uses it, so the arrow keys select an alignment. Nothing else changes for people using Studio.
