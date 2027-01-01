# @texivora/fonts-plugin

## 0.2.26

### Patch Changes

- Updated dependencies [f3ec2c9]
  - @texivora/core-plugin@0.16.1

## 0.2.25

### Patch Changes

- Updated dependencies [3abf8c3]
  - @texivora/core-plugin@0.16.0

## 0.2.24

### Patch Changes

- 332eb49: Use the plugin SDK that lets a UI plugin draw an image
- Updated dependencies [332eb49]
  - @texivora/action-row-ui-plugin@0.1.10
  - @texivora/core-plugin@0.15.1
  - @texivora/define-plugin@0.0.5
  - @texivora/settings-ui-plugin@0.2.10
  - @texivora/theme-plugin@0.4.5

## 0.2.23

### Patch Changes

- Updated dependencies [63b35e2]
  - @texivora/core-plugin@0.15.0

## 0.2.22

### Patch Changes

- @texivora/action-row-ui-plugin@0.1.9
  - @texivora/settings-ui-plugin@0.2.9

## 0.2.21

### Patch Changes

- 7c1b6b0: Use the plugin SDK 0.27, in which plugins use each other on the server
- Updated dependencies [7c1b6b0]
  - @texivora/define-plugin@0.0.4
  - @texivora/theme-plugin@0.4.4
  - @texivora/action-row-ui-plugin@0.1.8
  - @texivora/settings-ui-plugin@0.2.8
  - @texivora/core-plugin@0.14.1

## 0.2.20

### Patch Changes

- Updated dependencies [7c1b6b0]
  - @texivora/core-plugin@0.14.0

## 0.2.19

### Patch Changes

- Updated dependencies [cc941a9]
  - @texivora/core-plugin@0.13.0

## 0.2.18

### Patch Changes

- Updated dependencies [4fc51fb]
  - @texivora/core-plugin@0.12.0

## 0.2.17

### Patch Changes

- @texivora/action-row-ui-plugin@0.1.7
  - @texivora/settings-ui-plugin@0.2.7

## 0.2.16

### Patch Changes

- Updated dependencies [cb7a948]
  - @texivora/core-plugin@0.11.0
  - @texivora/action-row-ui-plugin@0.1.6
  - @texivora/settings-ui-plugin@0.2.6

## 0.2.15

### Patch Changes

- ce14f66: A plugin that fails is tried again three times and then turned off, with a notice that says what failed and can reinstall it
- Updated dependencies [ce14f66]
  - @texivora/action-row-ui-plugin@0.1.5
  - @texivora/core-plugin@0.10.3
  - @texivora/define-plugin@0.0.3
  - @texivora/settings-ui-plugin@0.2.5
  - @texivora/theme-plugin@0.4.3

## 0.2.14

### Patch Changes

- 80a152f: Use the plugin SDK that lets a plugin read its files
- Updated dependencies [80a152f]
  - @texivora/action-row-ui-plugin@0.1.4
  - @texivora/core-plugin@0.10.2
  - @texivora/define-plugin@0.0.2
  - @texivora/settings-ui-plugin@0.2.4
  - @texivora/theme-plugin@0.4.2

## 0.2.13

### Patch Changes

- Updated dependencies [20658d9]
  - @texivora/ui@0.13.0

## 0.2.12

### Patch Changes

- @texivora/action-row-ui-plugin@0.1.3
  - @texivora/settings-ui-plugin@0.2.3

## 0.2.11

### Patch Changes

- 0cad6d2: The plugins that come with Texivora say who made them in one place
- Updated dependencies [0cad6d2]
  - @texivora/action-row-ui-plugin@0.1.2
  - @texivora/core-plugin@0.10.1
  - @texivora/define-plugin@0.0.1
  - @texivora/settings-ui-plugin@0.2.2
  - @texivora/theme-plugin@0.4.1

## 0.2.10

### Patch Changes

- @texivora/action-row-ui-plugin@0.1.1
  - @texivora/settings-ui-plugin@0.2.1

## 0.2.9

### Patch Changes

- 8aa33c8: Settings, SEO, fonts, roles and the right sidebar of the editor now show what you can change in the same way. A page also says whether its search title, description and share image are its own, with a button to inherit the site's
- Updated dependencies [8aa33c8]
  - @texivora/ui@0.12.4
  - @texivora/action-row-ui-plugin@0.1.0
  - @texivora/settings-ui-plugin@0.2.0

## 0.2.8

### Patch Changes

- d217fd3: Address the reviews of the screens, settings pages and inspector sections of plugins

## 0.2.7

### Patch Changes

- @texivora/settings-ui-plugin@0.1.5

## 0.2.6

### Patch Changes

- 416b1f4: Let plugins bring whole screens of a project, and make Theme and Assets such plugins
- Updated dependencies [416b1f4]
  - @texivora/theme-plugin@0.4.0

## 0.2.5

### Patch Changes

- 0d48441: Keep fonts that no text is drawn in out of published sites, and fix who can upload fonts, find releases and move entries in the sidebar

## 0.2.4

### Patch Changes

- @texivora/settings-ui-plugin@0.1.4

## 0.2.3

### Patch Changes

- a96d8e8: Make the layout of Studio a plugin, and add a recovery screen where you can turn off a plugin that breaks Studio
- Updated dependencies [a96d8e8]
  - @texivora/settings-ui-plugin@0.1.3
  - @texivora/core-plugin@0.10.0

## 0.2.2

### Patch Changes

- Updated dependencies [0a53913]
  - @texivora/core-plugin@0.9.0
  - @texivora/settings-ui-plugin@0.1.2

## 0.2.1

### Patch Changes

- e97eb71: Draw the sidebar of a project with interface plugins
- Updated dependencies [e97eb71]
  - @texivora/settings-ui-plugin@0.1.1

## 0.2.0

### Minor Changes

- ed8e9d5: Give the SEO screen the same look as the other screens of a project, and only show the font buttons that someone can use

### Patch Changes

- Updated dependencies [ed8e9d5]
  - @texivora/settings-ui-plugin@0.1.0
  - @texivora/core-plugin@0.8.1
  - @texivora/theme-plugin@0.3.1

## 0.1.1

### Patch Changes

- 0821397: Sites only get the files of fonts that their own pages use, and publish again
  when one of those gets other files. Fonts from the catalog come with all of
  their languages, or can't be added. Page settings show the address that a page
  is really published at.
- Updated dependencies [0821397]
  - @texivora/ui@0.12.3

## 0.1.0

### Minor Changes

- b612aed: Add fonts to a project, from a catalog of more than 3,000 open ones or your own files, and use them in text styles and on pages. Published sites serve the fonts themselves.

### Patch Changes

- Updated dependencies [b612aed]
  - @texivora/core-plugin@0.8.0
  - @texivora/theme-plugin@0.3.0

## 0.0.9

### Patch Changes

- Updated dependencies [5dd7e4f]
  - @texivora/core-plugin@0.7.0

## 0.0.8

### Patch Changes

- Updated dependencies [e16a887]
  - @texivora/core-plugin@0.6.0

## 0.0.7

### Patch Changes

- Updated dependencies [73e3c6c]
  - @texivora/core-plugin@0.5.0

## 0.0.6

### Patch Changes

- Updated dependencies [f5f15ea]
  - @texivora/core-plugin@0.4.0

## 0.0.5

### Patch Changes

- Updated dependencies [30ff1bb]
  - @texivora/core-plugin@0.3.0
  - @texivora/theme-plugin@0.2.1

## 0.0.4

### Patch Changes

- Updated dependencies [bb1b170]
  - @texivora/ui@0.12.2
  - @texivora/core-plugin@0.2.0

## 0.0.3

### Patch Changes

- Updated dependencies [a4ba3ef]
  - @texivora/core-plugin@0.1.1
  - @texivora/theme-plugin@0.2.0

## 0.0.2

### Patch Changes

- Updated dependencies [21ff059]
  - @texivora/core-plugin@0.1.0

## 0.0.1

### Patch Changes

- Updated dependencies [3f44e5b]
  - @texivora/theme-plugin@0.1.2
