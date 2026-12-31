# @texivora/theme-plugin

## 0.4.5

### Patch Changes

- 332eb49: Use the plugin SDK that lets a UI plugin draw an image
- Updated dependencies [332eb49]
  - @texivora/define-plugin@0.0.5

## 0.4.4

### Patch Changes

- 7c1b6b0: Use the plugin SDK 0.27, in which plugins use each other on the server
- Updated dependencies [7c1b6b0]
  - @texivora/define-plugin@0.0.4

## 0.4.3

### Patch Changes

- ce14f66: A plugin that fails is tried again three times and then turned off, with a notice that says what failed and can reinstall it
- Updated dependencies [ce14f66]
  - @texivora/define-plugin@0.0.3

## 0.4.2

### Patch Changes

- 80a152f: Use the plugin SDK that lets a plugin read its files
- Updated dependencies [80a152f]
  - @texivora/define-plugin@0.0.2

## 0.4.1

### Patch Changes

- 0cad6d2: The plugins that come with Texivora say who made them in one place
- Updated dependencies [0cad6d2]
  - @texivora/define-plugin@0.0.1

## 0.4.0

### Minor Changes

- 416b1f4: Let plugins bring whole screens of a project, and make Theme and Assets such plugins

## 0.3.1

### Patch Changes

- ed8e9d5: Give the SEO screen the same look as the other screens of a project, and only show the font buttons that someone can use

## 0.3.0

### Minor Changes

- b612aed: Add fonts to a project, from a catalog of more than 3,000 open ones or your own files, and use them in text styles and on pages. Published sites serve the fonts themselves.

## 0.2.1

### Patch Changes

- 30ff1bb: Plugins are defined with plain objects, and their views can use the queries and actions of every plugin they build on.

## 0.2.0

### Minor Changes

- a4ba3ef: What people can do in a project is listed by the plugins that offer it.

## 0.1.2

### Patch Changes

- 3f44e5b: Notes finds and saves its own notes, so the backend no longer needs code for that.

## 0.1.1

### Patch Changes

- b427e99: Notes names each thing that people can do with it, such as writing notes, so that roles can allow them one by one later.

## 0.1.0

### Minor Changes

- b36497c: Let plugins build on each other. Theme toggle now uses the color scheme that the new Theme plugin offers, and the place for actions that the new Editor plugin offers. Projects that have it keep it as it is.
