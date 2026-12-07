# @texivora/studio

## 0.4.1

### Patch Changes

- Updated dependencies [3a22233]
  - @texivora/backend@0.5.0

## 0.4.0

### Minor Changes

- 93bda88: Add account-synced Appearance settings with visual circular, rounded-square and square application icon choices. Default to circular icons throughout Studio.

### Patch Changes

- Updated dependencies [93bda88]
  - @texivora/backend@0.4.0
  - @texivora/kernel@0.3.0

## 0.3.1

### Patch Changes

- 3eddbe7: Keep the application icon panel the same height on every tab, and show progress inside the button while an icon is saved.
- Updated dependencies [3eddbe7]
  - @texivora/ui@0.3.1

## 0.3.0

### Minor Changes

- 1cff06b: Choose an application icon in one popover, or a drawer on mobile, and set the monogram's background color.

### Patch Changes

- Updated dependencies [1cff06b]
  - @texivora/ui@0.3.0
  - @texivora/backend@0.3.0
  - @texivora/kernel@0.2.0

## 0.2.1

### Patch Changes

- ea98f5e: Make feedback work while a drawer or dialog is open. Keep annotation tools off the feedback review.
- Updated dependencies [ea98f5e]
  - @texivora/ui@0.2.1

## 0.2.0

### Minor Changes

- 76f239e: Remove everything an account kept in the browser when it signs out, and reload pages opened by another account. Make feedback available to everyone signed in during local development. Check operation categories and actions when the server loads.
- ac25ef6: Add an annotation toolbar to feedback. Annotate one element or the entire page, or hold Ctrl (Command on a Mac) and click to select several elements for one note. Make Escape close an open note. Stop menus from opening while annotating. Show feedback tooltips and menus above the feedback panel.
- 664ca8a: Show a toast with a Refresh button when an open Studio tab is out of date. Refresh login and signup pages silently when their fields are empty. Add the shared shadcn Sonner toast. Clicking a toast no longer closes an open dialog or drawer.

### Patch Changes

- 45dd7c0: Group backend operations by category, define them with method chaining and refuse unregistered operation names. Refuse HEAD requests to image and icon routes, which could remove the image. Use create-error for backend errors.
- 38b88ff: Show the Texivora icon in browser tabs and on phone home screens.
- Updated dependencies [76f239e]
- Updated dependencies [45dd7c0]
- Updated dependencies [38b88ff]
- Updated dependencies [ac25ef6]
- Updated dependencies [664ca8a]
  - @texivora/backend@0.2.0
  - @texivora/ui@0.2.0

## 0.1.0

### Minor Changes

- 45b6aad: Add owner-only feedback capture with screenshots and annotations, review feedback as one issue by default or split it into separate GitHub issues, and keep files private. Delete stored attachments when an issue closes through a verified GitHub webhook. Add shared keyboard hint primitives.
- 0a274b2: Establish the first tracked release of the existing applications and shared packages. Each project has its own version and changelog; future releases bump only the projects affected by their changesets.

### Patch Changes

- Updated dependencies [45b6aad]
- Updated dependencies [0a274b2]
  - @texivora/backend@0.1.0
  - @texivora/ui@0.1.0
  - @texivora/kernel@0.1.0
