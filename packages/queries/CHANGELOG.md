# @texivora/queries

## 0.1.0

### Minor Changes

- 0d112d5: Give any element Loading, Error, Not found, Empty and custom states. Add them from the inspector's **States** section, design each from the state switcher in the editor bar, and limit an element to some states with **Show in**. The canvas follows development data in Automatic, drawing a skeleton while data loads and a dimmed row for an empty list. Published pages show each element's Ready design until they resolve states from data.
- 24e4478: Create scoped project variables from checked queries, fixed values or address parameters. Link text and images with display formats, repeat list templates, and design against development data while editing a variable’s query beside the page.

  Page document version 10 adds stable variable references. Older pages convert on read without rewriting history; rollback must retain the version 10 reader. Migration 0025 adds project variable documents and immutable revisions. Published live-data resolution follows in the published-data slice; existing static output keeps the element’s placeholder values.
- 33b83fb: Query a project's collections on the Data screen. **Query** opens an editor with two tabs over one query: Visual builds it as a flow chart of steps (a collection, joins along reference fields, filters, a group, a sort, columns and a limit), offering only the steps and choices that fit and marking steps that no longer do, and SQL writes it as one `SELECT`, completed and checked as it is typed. Results come from development data and follow edits after a pause, or wait for **Apply** when Apply live edits is off; through a mistake the last rows that ran stay. Selecting a step shows the rows at that point, and each step shows how many rows reach it. The new `queries.preview` operation needs the `design` permission, reads only development data, and returns at most 1,000 rows.
- 7d893ec: Name variables in plain words such as "All posts"; templates and conditions use the key derived from the name (`all_posts`). **Edit query** opens the variable's query in a dock below the canvas, sharing the space with the inspector as tabs on narrow screens. Dragging a variable onto the canvas is removed.

### Patch Changes

- Updated dependencies [4640292]
- Updated dependencies [b8f6b5d]
- Updated dependencies [385cb7f]
- Updated dependencies [d3307c3]
- Updated dependencies [f281a99]
- Updated dependencies [5a362f7]
- Updated dependencies [a724756]
- Updated dependencies [0105edf]
- Updated dependencies [40ba0ab]
- Updated dependencies [0d112d5]
- Updated dependencies [2e95f18]
- Updated dependencies [24e4478]
- Updated dependencies [a540ff9]
- Updated dependencies [74095d1]
- Updated dependencies [7492660]
- Updated dependencies [7d893ec]
  - @texivora/kernel@0.15.0
