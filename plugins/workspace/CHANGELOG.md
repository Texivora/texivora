# @texivora/workspace-plugin

## 0.6.9

### Patch Changes

- 332eb49: Use the plugin SDK that lets a UI plugin draw an image
- Updated dependencies [332eb49]
  - @texivora/base-ui-plugin@0.9.1
  - @texivora/define-plugin@0.0.5

## 0.6.8

### Patch Changes

- Updated dependencies [f0556ec]
  - @texivora/base-ui-plugin@0.9.0

## 0.6.7

### Patch Changes

- 7c1b6b0: Use the plugin SDK 0.27, in which plugins use each other on the server
- Updated dependencies [7c1b6b0]
  - @texivora/define-plugin@0.0.4
  - @texivora/base-ui-plugin@0.8.1

## 0.6.6

### Patch Changes

- Updated dependencies [ac04d65]
  - @texivora/base-ui-plugin@0.8.0

## 0.6.5

### Patch Changes

- Updated dependencies [cb7a948]
  - @texivora/base-ui-plugin@0.7.0

## 0.6.4

### Patch Changes

- ce14f66: A plugin that fails is tried again three times and then turned off, with a notice that says what failed and can reinstall it
- Updated dependencies [ce14f66]
  - @texivora/base-ui-plugin@0.6.4
  - @texivora/define-plugin@0.0.3

## 0.6.3

### Patch Changes

- 80a152f: Use the plugin SDK that lets a plugin read its files
- Updated dependencies [80a152f]
  - @texivora/base-ui-plugin@0.6.3
  - @texivora/define-plugin@0.0.2

## 0.6.2

### Patch Changes

- Updated dependencies [fb9f772]
  - @texivora/base-ui-plugin@0.6.2

## 0.6.1

### Patch Changes

- 0cad6d2: The plugins that come with Texivora say who made them in one place
- Updated dependencies [0cad6d2]
  - @texivora/base-ui-plugin@0.6.1
  - @texivora/define-plugin@0.0.1

## 0.6.0

### Minor Changes

- 55cd9c1: Agents can use what your plugins do, such as setting the title, icon and share image of a site or adding fonts. It waits in their draft until you accept it. The preview of SEO now shows what Home has of its own

## 0.5.0

### Minor Changes

- 2e01bae: Theme, Assets, Plugins and the screens of your site are in a menu beside the project's name. Releases, Domains, Redirects and SEO each have their own entry there and open in their own tab

### Patch Changes

- Updated dependencies [2e01bae]
  - @texivora/base-ui-plugin@0.6.0

## 0.4.2

### Patch Changes

- ed8e9d5: Give the SEO screen the same look as the other screens of a project, and only show the font buttons that someone can use

## 0.4.1

### Patch Changes

- b612aed: Add fonts to a project, from a catalog of more than 3,000 open ones or your own files, and use them in text styles and on pages. Published sites serve the fonts themselves.

## 0.4.0

### Minor Changes

- 5dd7e4f: Each page can have its own share image, next to its title and description, with previews of the search result and the shared link. Pages without one show the share image of their site.

## 0.3.0

### Minor Changes

- e16a887: A site can have its own title, description, icon and share image, and can ask search engines to leave it out. The new SEO plugin brings a screen for this beside the releases of a site.

## 0.2.0

### Minor Changes

- f5f15ea: The owner of a workspace can make roles of their own, which say exactly what someone can do in the projects they share.

## 0.1.1

### Patch Changes

- 30ff1bb: Plugins are defined with plain objects, and their views can use the queries and actions of every plugin they build on.

## 0.1.0

### Minor Changes

- a4ba3ef: What people can do in a project is listed by the plugins that offer it.
