# @texivora/core-plugin

## 0.16.1

### Patch Changes

- f3ec2c9: Choose allowed file types or extensions for each upload input in a project MCP tool. Agents see the rules before they upload, and Texivora checks them at upload and when the tool runs.

## 0.16.0

### Minor Changes

- 3abf8c3: Show what a link says about itself, such as its title and image, in what plugins draw and in the rules of conditions

## 0.15.1

### Patch Changes

- 332eb49: Use the plugin SDK that lets a UI plugin draw an image
- Updated dependencies [332eb49]
  - @texivora/define-plugin@0.0.5

## 0.15.0

### Minor Changes

- 63b35e2: Let the tools of a project add and change the items of its collections

## 0.14.1

### Patch Changes

- Updated dependencies [7c1b6b0]
  - @texivora/define-plugin@0.0.4

## 0.14.0

### Minor Changes

- 7c1b6b0: Make a PDF of a LaTeX document with a button beside it, or as a step of a tool for agents

## 0.13.0

### Minor Changes

- cc941a9: A tool for agents can ask first: what an agent wants to do with it waits until someone accepts it

## 0.12.0

### Minor Changes

- 4fc51fb: A project has an MCP server of its own, with tools for agents that you make from what your plugins can do

## 0.11.0

### Minor Changes

- cb7a948: Notifications are plugins: one shows what happened, and another one is the bell, which is made of the new Button and Popover

## 0.10.3

### Patch Changes

- ce14f66: A plugin that fails is tried again three times and then turned off, with a notice that says what failed and can reinstall it
- Updated dependencies [ce14f66]
  - @texivora/define-plugin@0.0.3

## 0.10.2

### Patch Changes

- 80a152f: Use the plugin SDK that lets a plugin read its files
- Updated dependencies [80a152f]
  - @texivora/define-plugin@0.0.2

## 0.10.1

### Patch Changes

- 0cad6d2: The plugins that come with Texivora say who made them in one place
- Updated dependencies [0cad6d2]
  - @texivora/define-plugin@0.0.1

## 0.10.0

### Minor Changes

- a96d8e8: Make the layout of Studio a plugin, and add a recovery screen where you can turn off a plugin that breaks Studio

## 0.9.0

### Minor Changes

- 0a53913: Let plugins put entries in the sidebar of a project and open them in tabs, and show Theme, Assets, Plugins and Releases there instead of in a menu

## 0.8.1

### Patch Changes

- ed8e9d5: Give the SEO screen the same look as the other screens of a project, and only show the font buttons that someone can use

## 0.8.0

### Minor Changes

- b612aed: Add fonts to a project, from a catalog of more than 3,000 open ones or your own files, and use them in text styles and on pages. Published sites serve the fonts themselves.

## 0.7.0

### Minor Changes

- 5dd7e4f: Each page can have its own share image, next to its title and description, with previews of the search result and the shared link. Pages without one show the share image of their site.

## 0.6.0

### Minor Changes

- e16a887: A site can have its own title, description, icon and share image, and can ask search engines to leave it out. The new SEO plugin brings a screen for this beside the releases of a site.

## 0.5.0

### Minor Changes

- 73e3c6c: Lock an element so that others can change the page around it, but not the element. The owner of a workspace chooses what the lock keeps: everything, or only its text, colors, size, position or links. Agents that work for others keep to it too.

## 0.4.0

### Minor Changes

- f5f15ea: The owner of a workspace can make roles of their own, which say exactly what someone can do in the projects they share.

## 0.3.0

### Minor Changes

- 30ff1bb: Plugins are defined with plain objects, and their views can use the queries and actions of every plugin they build on.

## 0.2.0

### Minor Changes

- bb1b170: The settings show which version of Studio is running, with a button that checks for a newer one.

## 0.1.1

### Patch Changes

- a4ba3ef: What people can do in a project is listed by the plugins that offer it.

## 0.1.0

### Minor Changes

- 21ff059: A plugin of a workspace can decide what people can't do in its projects.
