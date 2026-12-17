---
"@texivora/studio": patch
"@texivora/backend": patch
"@texivora/kernel": patch
"@texivora/ui": patch
---

Move Query into a shadcn sidebar footer with open and close indicators, keep dock height in local state, and expand selected graph nodes into animated inline editors. Center table empty and error states in the available content area.

Keep dock actions in the query header and node actions together, align the sidebar and table footers, and place Result below suggested steps. Use a single Data environment switch and add Ctrl/Cmd+J to toggle the query panel, including from the SQL editor. Animate panel layouts and graph bounds toward stable targets with reduced-motion support.

Choose 1–100 sample items in a dialog. A labeled Live/Development switch controls collection browsing and read-only Data query previews together; page canvases continue using development data. Preview caches retain successful rows only within the same project, backend and environment. Existing query-preview callers default to development data, with unchanged authorization and project isolation. No migration is required.

Show sample-generation failures inside the dialog while preserving the entered count for retry. Bind the requested slugs as one JSON value so larger batches, including 35 and 100 items, stay within the database parameter limit while retaining atomic authorization, capacity, field-revision and address checks.
