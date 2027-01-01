# @texivora/editor-plugin

## 0.14.1

### Patch Changes

- Updated dependencies [f3ec2c9]
  - @texivora/core-plugin@0.16.1

## 0.14.0

### Minor Changes

- 3abf8c3: Show what a link says about itself, such as its title and image, in what plugins draw and in the rules of conditions

### Patch Changes

- Updated dependencies [3abf8c3]
  - @texivora/core-plugin@0.16.0

## 0.13.0

### Minor Changes

- f242115: Decide what an element shows with conditions: rules about your data, of which the first true one wins

## 0.12.0

### Minor Changes

- 68b97f8: Fill elements of plugins, such as link cards, from collection fields and component props, and show a chosen image larger when you rest on it

## 0.11.1

### Patch Changes

- Updated dependencies [332eb49]
  - @texivora/core-plugin@0.15.1
  - @texivora/define-plugin@0.0.5
  - @texivora/workspace-plugin@0.6.9

## 0.11.0

### Minor Changes

- 332eb49: Put a link with a title, a description and your own picture on a page, and let elements of plugins show images of the library

## 0.10.1

### Patch Changes

- Updated dependencies [63b35e2]
  - @texivora/core-plugin@0.15.0

## 0.10.0

### Minor Changes

- f0556ec: Let clients change the words and images of pages in a form, without the design

### Patch Changes

- @texivora/workspace-plugin@0.6.8

## 0.9.12

### Patch Changes

- 7c1b6b0: Use the plugin SDK 0.27, in which plugins use each other on the server
- Updated dependencies [7c1b6b0]
  - @texivora/define-plugin@0.0.4
  - @texivora/workspace-plugin@0.6.7
  - @texivora/core-plugin@0.14.1

## 0.9.11

### Patch Changes

- Updated dependencies [7c1b6b0]
  - @texivora/core-plugin@0.14.0

## 0.9.10

### Patch Changes

- Updated dependencies [cc941a9]
  - @texivora/core-plugin@0.13.0

## 0.9.9

### Patch Changes

- Updated dependencies [4fc51fb]
  - @texivora/core-plugin@0.12.0

## 0.9.8

### Patch Changes

- @texivora/workspace-plugin@0.6.6

## 0.9.7

### Patch Changes

- Updated dependencies [cb7a948]
  - @texivora/core-plugin@0.11.0
  - @texivora/workspace-plugin@0.6.5

## 0.9.6

### Patch Changes

- ce14f66: A plugin that fails is tried again three times and then turned off, with a notice that says what failed and can reinstall it
- Updated dependencies [ce14f66]
  - @texivora/core-plugin@0.10.3
  - @texivora/define-plugin@0.0.3
  - @texivora/workspace-plugin@0.6.4

## 0.9.5

### Patch Changes

- 80a152f: Use the plugin SDK that lets a plugin read its files
- Updated dependencies [80a152f]
  - @texivora/core-plugin@0.10.2
  - @texivora/define-plugin@0.0.2
  - @texivora/workspace-plugin@0.6.3

## 0.9.4

### Patch Changes

- @texivora/workspace-plugin@0.6.2

## 0.9.3

### Patch Changes

- 0cad6d2: The plugins that come with Texivora say who made them in one place
- Updated dependencies [0cad6d2]
  - @texivora/core-plugin@0.10.1
  - @texivora/define-plugin@0.0.1
  - @texivora/workspace-plugin@0.6.1

## 0.9.2

### Patch Changes

- Updated dependencies [55cd9c1]
  - @texivora/workspace-plugin@0.6.0

## 0.9.1

### Patch Changes

- Updated dependencies [2e01bae]
  - @texivora/workspace-plugin@0.5.0

## 0.9.0

### Minor Changes

- d217fd3: Address the reviews of the screens, settings pages and inspector sections of plugins

## 0.8.0

### Minor Changes

- bcdd975: Put what a plugin draws on a page, change its values and its CSS, and publish it

## 0.7.0

### Minor Changes

- 5b48d79: Let plugins put tools in the toolbar of the canvas, and make Studio's own a plugin

## 0.6.0

### Minor Changes

- 8395057: Let plugins put sections in the inspector, and make Studio's own a plugin

## 0.5.4

### Patch Changes

- Updated dependencies [a96d8e8]
  - @texivora/core-plugin@0.10.0

## 0.5.3

### Patch Changes

- Updated dependencies [0a53913]
  - @texivora/core-plugin@0.9.0

## 0.5.2

### Patch Changes

- ed8e9d5: Give the SEO screen the same look as the other screens of a project, and only show the font buttons that someone can use
- Updated dependencies [ed8e9d5]
  - @texivora/core-plugin@0.8.1
  - @texivora/workspace-plugin@0.4.2

## 0.5.1

### Patch Changes

- b612aed: Add fonts to a project, from a catalog of more than 3,000 open ones or your own files, and use them in text styles and on pages. Published sites serve the fonts themselves.
- Updated dependencies [b612aed]
  - @texivora/core-plugin@0.8.0
  - @texivora/workspace-plugin@0.4.1

## 0.5.0

### Minor Changes

- 5dd7e4f: Each page can have its own share image, next to its title and description, with previews of the search result and the shared link. Pages without one show the share image of their site.

### Patch Changes

- Updated dependencies [5dd7e4f]
  - @texivora/core-plugin@0.7.0
  - @texivora/workspace-plugin@0.4.0

## 0.4.2

### Patch Changes

- Updated dependencies [e16a887]
  - @texivora/core-plugin@0.6.0
  - @texivora/workspace-plugin@0.3.0

## 0.4.1

### Patch Changes

- 8b503cc: A role works with only one of its actions: someone who may only publish can publish a site with collections, and someone who may only choose its address finds its domains. Taking away access also stops what someone is doing at that moment, and drafts of items stay hidden when a role changes while they are read. A lock on links tells the same words in two places apart, one on texts lets a list change its spacing, and one on a copy lets its component change what the copy doesn't show.

## 0.4.0

### Minor Changes

- 3af630c: The owner of a workspace can hide a page, or an element of one, from a role. People with that role, and their agents, don't see it in Studio, and it stays when they save.

## 0.3.0

### Minor Changes

- 73e3c6c: Lock an element so that others can change the page around it, but not the element. The owner of a workspace chooses what the lock keeps: everything, or only its text, colors, size, position or links. Agents that work for others keep to it too.

### Patch Changes

- Updated dependencies [73e3c6c]
  - @texivora/core-plugin@0.5.0

## 0.2.3

### Patch Changes

- Updated dependencies [f5f15ea]
  - @texivora/core-plugin@0.4.0
  - @texivora/workspace-plugin@0.2.0

## 0.2.2

### Patch Changes

- 30ff1bb: Plugins are defined with plain objects, and their views can use the queries and actions of every plugin they build on.
- Updated dependencies [30ff1bb]
  - @texivora/core-plugin@0.3.0
  - @texivora/workspace-plugin@0.1.1

## 0.2.1

### Patch Changes

- Updated dependencies [bb1b170]
  - @texivora/core-plugin@0.2.0

## 0.2.0

### Minor Changes

- a4ba3ef: What people can do in a project is listed by the plugins that offer it.

### Patch Changes

- Updated dependencies [a4ba3ef]
  - @texivora/core-plugin@0.1.1
  - @texivora/workspace-plugin@0.1.0

## 0.1.3

### Patch Changes

- Updated dependencies [21ff059]
  - @texivora/core-plugin@0.1.0

## 0.1.2

### Patch Changes

- 3f44e5b: Notes finds and saves its own notes, so the backend no longer needs code for that.

## 0.1.1

### Patch Changes

- b427e99: Notes names each thing that people can do with it, such as writing notes, so that roles can allow them one by one later.

## 0.1.0

### Minor Changes

- b36497c: Let plugins build on each other. Theme toggle now uses the color scheme that the new Theme plugin offers, and the place for actions that the new Editor plugin offers. Projects that have it keep it as it is.
