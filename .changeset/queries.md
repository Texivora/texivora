---
"@texivora/studio": minor
"@texivora/backend": minor
"@texivora/queries": minor
---

Query a project's collections on the Data screen. **Query** opens an editor with two tabs over one query: Visual builds it as a flow chart of steps (a collection, joins along reference fields, filters, a group, a sort, columns and a limit), offering only the steps and choices that fit and marking steps that no longer do, and SQL writes it as one `SELECT`, completed and checked as it is typed. Results come from development data and follow edits after a pause, or wait for **Apply** when Apply live edits is off; through a mistake the last rows that ran stay. Selecting a step shows the rows at that point, and each step shows how many rows reach it. The new `queries.preview` operation needs the `design` permission, reads only development data, and returns at most 1,000 rows.
