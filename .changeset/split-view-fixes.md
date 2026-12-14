---
"@texivora/studio": patch
---

Split view fixes: the editor and Releases now lay out by the width of their pane, so a narrow pane stacks the inspector or release list instead of pushing the canvas or preview out of view. Each pane keeps its own zoom, even when both show the same page, and one click focuses the copy of a page shown twice. Closing the page beside an empty pane ends the split, **Open in split view** works from a release's menu inside a pane, Ctrl-clicking a link opens it alone in a new tab, and opening a split keeps a previewed page in preview.
