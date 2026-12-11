---
"@texivora/studio": patch
"@texivora/kernel": patch
"@texivora/page-renderer": patch
"@texivora/backend": patch
"@texivora/sites": patch
---

Signing out clears unsaved drafts and undo history from the browser tab, and closing a project's tab forgets its session. Each page keeps its own undo history and zoom while switching pages. Resizing text while editing it keeps the new text. The page name and page switcher move from above the canvas into the project bar.

Elements pinned to both sides keep their size, and published pages place bottom and center pins at the bottom and middle of the window. Nested combined shapes open one level at a time and keep their parts in place, and links to a part of a combined shape go to the whole shape.

Older site addresses that look like version addresses keep working. An automatic publish no longer undoes a rollback, a page that replaces a deleted Home keeps one address, and changing a published project to CMS or API/backend takes its site offline.
