---
"@texivora/studio": patch
"@texivora/page-renderer": patch
---

Scale the editable shapes inside combined geometry when resizing with handles or inspector dimensions, including nested combinations and live drag previews.

Replace the entire Studio builder on phones with a full-screen unsupported message, without a header, navigation, editor controls or command shortcuts.

Fit a combined shape's box to the outline it makes, so it selects, moves and resizes by the new shape. The shapes it was made from no longer show outlines or catch clicks until you double-click into it. Combined shapes inside another combined shape no longer paint over the result, so combining combined shapes shows the new outline.
