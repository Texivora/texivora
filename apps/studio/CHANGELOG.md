# @texivora/studio

## 0.157.5

### Patch Changes

- Updated dependencies [b917e06]
  - @texivora/backend@0.113.5

## 0.157.4

### Patch Changes

- 8611133: Browse project plugins by category, search across the catalog, and filter by author, built-in source, installation, or available updates.
- Updated dependencies [8611133]
  - @texivora/backend@0.113.4

## 0.157.3

### Patch Changes

- f3ec2c9: Choose allowed file types or extensions for each upload input in a project MCP tool. Agents see the rules before they upload, and Texivora checks them at upload and when the tool runs.
- Updated dependencies [f3ec2c9]
  - @texivora/backend@0.113.3
  - @texivora/core-plugin@0.16.1
  - @texivora/editor-plugin@0.14.1
  - @texivora/notifications-plugin@0.1.8

## 0.157.2

### Patch Changes

- 44d1235: Show project files as cards with icons from their viewers. Fix the error that could turn off file viewers while preloading a file.

  Use Studio’s shared project pane layout for plugin screens. Place each screen’s controls, including Upload in Files and New tool in MCP server, in the project bar.
- Updated dependencies [44d1235]
  - @texivora/tabs-plugin@0.5.0
  - @texivora/backend@0.113.2
  - @texivora/tab-link-plugin@0.1.19

## 0.157.1

### Patch Changes

- 8628666: Keep what a plugin does for a draft in the draft until it is done, so that it isn't lost if Studio is interrupted
- Updated dependencies [8628666]
  - @texivora/backend@0.113.1

## 0.157.0

### Minor Changes

- c479fac: See where each image is used, such as an item of a collection, and filter and sort the images of a project. Images that are still used can no longer be deleted

### Patch Changes

- Updated dependencies [c479fac]
  - @texivora/backend@0.113.0
  - @texivora/kernel@0.77.0
  - @texivora/page-renderer@0.24.12
  - @texivora/queries@0.10.44
  - @texivora/theme-import@0.6.17
  - @texivora/icons-plugin@0.10.31

## 0.156.0

### Minor Changes

- fc39bd4: Decide with rules what a text says, which picture an image shows and whether an element shows at all

### Patch Changes

- Updated dependencies [fc39bd4]
  - @texivora/backend@0.112.0
  - @texivora/kernel@0.76.0
  - @texivora/page-renderer@0.24.11
  - @texivora/queries@0.10.43
  - @texivora/theme-import@0.6.16
  - @texivora/icons-plugin@0.10.30

## 0.155.0

### Minor Changes

- 3abf8c3: Show what a link says about itself, such as its title and image, in what plugins draw and in the rules of conditions

### Patch Changes

- Updated dependencies [3abf8c3]
  - @texivora/backend@0.111.0
  - @texivora/core-plugin@0.16.0
  - @texivora/editor-plugin@0.14.0
  - @texivora/kernel@0.75.0
  - @texivora/notifications-plugin@0.1.7
  - @texivora/page-renderer@0.24.10
  - @texivora/queries@0.10.42
  - @texivora/theme-import@0.6.15
  - @texivora/icons-plugin@0.10.29

## 0.154.0

### Minor Changes

- f242115: Decide what an element shows with conditions: rules about your data, of which the first true one wins

### Patch Changes

- Updated dependencies [f242115]
  - @texivora/backend@0.110.0
  - @texivora/editor-plugin@0.13.0
  - @texivora/kernel@0.74.0
  - @texivora/page-renderer@0.24.9
  - @texivora/queries@0.10.41
  - @texivora/theme-import@0.6.14
  - @texivora/icons-plugin@0.10.28

## 0.153.0

### Minor Changes

- 68b97f8: Fill elements of plugins, such as link cards, from collection fields and component props, and show a chosen image larger when you rest on it

### Patch Changes

- Updated dependencies [68b97f8]
  - @texivora/backend@0.109.0
  - @texivora/editor-plugin@0.12.0
  - @texivora/kernel@0.73.0
  - @texivora/page-renderer@0.24.8
  - @texivora/queries@0.10.40
  - @texivora/theme-import@0.6.13
  - @texivora/icons-plugin@0.10.27

## 0.152.1

### Patch Changes

- Updated dependencies [332eb49]
  - @texivora/base-ui-plugin@0.9.1
  - @texivora/button-ui-plugin@0.1.4
  - @texivora/card-ui-plugin@0.1.11
  - @texivora/core-plugin@0.15.1
  - @texivora/define-plugin@0.0.5
  - @texivora/home-plugin@0.1.11
  - @texivora/icons-plugin@0.10.26
  - @texivora/notifications-plugin@0.1.6
  - @texivora/popover-ui-plugin@0.1.2
  - @texivora/sidebar-plugin@0.5.1
  - @texivora/sidebar-ui-plugin@0.1.16
  - @texivora/studio-plugin@0.4.4
  - @texivora/tab-link-plugin@0.1.18
  - @texivora/tabs-plugin@0.4.3
  - @texivora/theme-plugin@0.4.5
  - @texivora/viewer-ui-plugin@0.1.3
  - @texivora/workspace-plugin@0.6.9
  - @texivora/search-plugin@0.1.11
  - @texivora/backend@0.108.4
  - @texivora/editor-plugin@0.11.1

## 0.152.0

### Minor Changes

- 332eb49: Put a link with a title, a description and your own picture on a page, and let elements of plugins show images of the library

### Patch Changes

- Updated dependencies [332eb49]
  - @texivora/backend@0.108.3
  - @texivora/editor-plugin@0.11.0
  - @texivora/kernel@0.72.2
  - @texivora/page-renderer@0.24.7
  - @texivora/queries@0.10.39
  - @texivora/theme-import@0.6.12
  - @texivora/icons-plugin@0.10.25

## 0.151.2

### Patch Changes

- efe50e5: Show all of a component while you edit it, with the pictures and words of a copy on the page
- Updated dependencies [efe50e5]
  - @texivora/kernel@0.72.1
  - @texivora/page-renderer@0.24.6
  - @texivora/backend@0.108.2
  - @texivora/queries@0.10.38
  - @texivora/theme-import@0.6.11
  - @texivora/icons-plugin@0.10.24

## 0.151.1

### Patch Changes

- be03bc6: Let agents ask plugins for what takes no input, also with an empty one
- Updated dependencies [be03bc6]
  - @texivora/backend@0.108.1

## 0.151.0

### Minor Changes

- 63b35e2: Let the tools of a project add and change the items of its collections

### Patch Changes

- Updated dependencies [63b35e2]
  - @texivora/backend@0.108.0
  - @texivora/core-plugin@0.15.0
  - @texivora/editor-plugin@0.10.1
  - @texivora/notifications-plugin@0.1.5

## 0.150.0

### Minor Changes

- 883e6eb: Show pages, collections and files in the sidebar of people who only change content

### Patch Changes

- Updated dependencies [883e6eb]
  - @texivora/sidebar-plugin@0.5.0
  - @texivora/backend@0.107.1

## 0.149.0

### Minor Changes

- f0556ec: Let clients change the words and images of pages in a form, without the design

### Patch Changes

- Updated dependencies [f0556ec]
  - @texivora/backend@0.107.0
  - @texivora/kernel@0.72.0
  - @texivora/base-ui-plugin@0.9.0
  - @texivora/editor-plugin@0.10.0
  - @texivora/page-renderer@0.24.5
  - @texivora/queries@0.10.37
  - @texivora/theme-import@0.6.10
  - @texivora/icons-plugin@0.10.23
  - @texivora/home-plugin@0.1.10
  - @texivora/search-plugin@0.1.10
  - @texivora/studio-plugin@0.4.3
  - @texivora/tabs-plugin@0.4.2
  - @texivora/button-ui-plugin@0.1.3
  - @texivora/card-ui-plugin@0.1.10
  - @texivora/sidebar-ui-plugin@0.1.15
  - @texivora/viewer-ui-plugin@0.1.2
  - @texivora/workspace-plugin@0.6.8
  - @texivora/tab-link-plugin@0.1.17
  - @texivora/sidebar-plugin@0.4.10

## 0.148.1

### Patch Changes

- Updated dependencies [7c1b6b0]
  - @texivora/define-plugin@0.0.4
  - @texivora/editor-plugin@0.9.12
  - @texivora/home-plugin@0.1.9
  - @texivora/icons-plugin@0.10.22
  - @texivora/notifications-plugin@0.1.4
  - @texivora/sidebar-plugin@0.4.9
  - @texivora/studio-plugin@0.4.2
  - @texivora/tab-link-plugin@0.1.16
  - @texivora/tabs-plugin@0.4.1
  - @texivora/theme-plugin@0.4.4
  - @texivora/base-ui-plugin@0.8.1
  - @texivora/button-ui-plugin@0.1.2
  - @texivora/card-ui-plugin@0.1.9
  - @texivora/popover-ui-plugin@0.1.1
  - @texivora/sidebar-ui-plugin@0.1.14
  - @texivora/viewer-ui-plugin@0.1.1
  - @texivora/workspace-plugin@0.6.7
  - @texivora/core-plugin@0.14.1
  - @texivora/search-plugin@0.1.9
  - @texivora/backend@0.106.1

## 0.148.0

### Minor Changes

- 7c1b6b0: Make a PDF of a LaTeX document with a button beside it, or as a step of a tool for agents

### Patch Changes

- Updated dependencies [7c1b6b0]
  - @texivora/backend@0.106.0
  - @texivora/core-plugin@0.14.0
  - @texivora/editor-plugin@0.9.11
  - @texivora/notifications-plugin@0.1.3

## 0.147.1

### Patch Changes

- 6dc17cf: Keep the address of a site in view after publishing it, without a notice on top

## 0.147.0

### Minor Changes

- cc941a9: A tool for agents can ask first: what an agent wants to do with it waits until someone accepts it

### Patch Changes

- Updated dependencies [cc941a9]
  - @texivora/backend@0.105.0
  - @texivora/core-plugin@0.13.0
  - @texivora/editor-plugin@0.9.10
  - @texivora/notifications-plugin@0.1.2

## 0.146.0

### Minor Changes

- 4fc51fb: A project has an MCP server of its own, with tools for agents that you make from what your plugins can do

### Patch Changes

- Updated dependencies [4fc51fb]
  - @texivora/backend@0.104.0
  - @texivora/core-plugin@0.12.0
  - @texivora/editor-plugin@0.9.9
  - @texivora/notifications-plugin@0.1.1

## 0.145.0

### Minor Changes

- ac04d65: Files of every type open much faster and in the same viewer, where images can be zoomed too, and text can be edited while it is saved

### Patch Changes

- Updated dependencies [ac04d65]
  - @texivora/backend@0.103.3
  - @texivora/base-ui-plugin@0.8.0
  - @texivora/tabs-plugin@0.4.0
  - @texivora/viewer-ui-plugin@0.1.0
  - @texivora/home-plugin@0.1.8
  - @texivora/search-plugin@0.1.8
  - @texivora/studio-plugin@0.4.1
  - @texivora/button-ui-plugin@0.1.1
  - @texivora/card-ui-plugin@0.1.8
  - @texivora/sidebar-ui-plugin@0.1.13
  - @texivora/workspace-plugin@0.6.6
  - @texivora/tab-link-plugin@0.1.15
  - @texivora/sidebar-plugin@0.4.8
  - @texivora/editor-plugin@0.9.8

## 0.144.0

### Minor Changes

- cb7a948: Notifications are plugins: one shows what happened, and another one is the bell, which is made of the new Button and Popover

### Patch Changes

- Updated dependencies [cb7a948]
  - @texivora/base-ui-plugin@0.7.0
  - @texivora/button-ui-plugin@0.1.0
  - @texivora/core-plugin@0.11.0
  - @texivora/notifications-plugin@0.1.0
  - @texivora/popover-ui-plugin@0.1.0
  - @texivora/studio-plugin@0.4.0
  - @texivora/home-plugin@0.1.7
  - @texivora/search-plugin@0.1.7
  - @texivora/tabs-plugin@0.3.2
  - @texivora/card-ui-plugin@0.1.7
  - @texivora/sidebar-ui-plugin@0.1.12
  - @texivora/workspace-plugin@0.6.5
  - @texivora/backend@0.103.2
  - @texivora/editor-plugin@0.9.7
  - @texivora/tab-link-plugin@0.1.14
  - @texivora/sidebar-plugin@0.4.7

## 0.143.0

### Minor Changes

- ce14f66: A plugin that fails is tried again three times and then turned off, with a notice that says what failed and can reinstall it

### Patch Changes

- Updated dependencies [ce14f66]
  - @texivora/backend@0.103.1
  - @texivora/icons-plugin@0.10.21
  - @texivora/base-ui-plugin@0.6.4
  - @texivora/card-ui-plugin@0.1.6
  - @texivora/core-plugin@0.10.3
  - @texivora/define-plugin@0.0.3
  - @texivora/editor-plugin@0.9.6
  - @texivora/home-plugin@0.1.6
  - @texivora/search-plugin@0.1.6
  - @texivora/sidebar-plugin@0.4.6
  - @texivora/sidebar-ui-plugin@0.1.11
  - @texivora/studio-plugin@0.3.5
  - @texivora/tab-link-plugin@0.1.13
  - @texivora/tabs-plugin@0.3.1
  - @texivora/theme-plugin@0.4.3
  - @texivora/workspace-plugin@0.6.4

## 0.142.0

### Minor Changes

- 054620b: PDFs open in Studio, with every page, text that can be selected and zoom

## 0.141.0

### Minor Changes

- 80a152f: Projects keep files of any type. Upload, open, edit and replace them in Studio, go back to an older version, and put one on the site at an address that stays the same.

### Patch Changes

- Updated dependencies [80a152f]
  - @texivora/backend@0.103.0
  - @texivora/kernel@0.71.0
  - @texivora/tabs-plugin@0.3.0
  - @texivora/page-renderer@0.24.4
  - @texivora/queries@0.10.36
  - @texivora/theme-import@0.6.9
  - @texivora/icons-plugin@0.10.20
  - @texivora/tab-link-plugin@0.1.12

## 0.140.1

### Patch Changes

- Updated dependencies [80a152f]
  - @texivora/base-ui-plugin@0.6.3
  - @texivora/card-ui-plugin@0.1.5
  - @texivora/core-plugin@0.10.2
  - @texivora/define-plugin@0.0.2
  - @texivora/editor-plugin@0.9.5
  - @texivora/home-plugin@0.1.5
  - @texivora/icons-plugin@0.10.19
  - @texivora/sidebar-plugin@0.4.5
  - @texivora/sidebar-ui-plugin@0.1.10
  - @texivora/studio-plugin@0.3.4
  - @texivora/tab-link-plugin@0.1.11
  - @texivora/theme-plugin@0.4.2
  - @texivora/workspace-plugin@0.6.3
  - @texivora/search-plugin@0.1.5
  - @texivora/tabs-plugin@0.2.5
  - @texivora/backend@0.102.2

## 0.140.0

### Minor Changes

- 20658d9: Domains, Redirects, SEO and Releases open inside Publish, and each can open in a new tab

### Patch Changes

- Updated dependencies [20658d9]
  - @texivora/ui@0.13.0
  - @texivora/sidebar-plugin@0.4.4
  - @texivora/tab-link-plugin@0.1.10
  - @texivora/sidebar-ui-plugin@0.1.9
  - @texivora/backend@0.102.1

## 0.139.1

### Patch Changes

- Updated dependencies [7ed4c8c]
  - @texivora/backend@0.102.1

## 0.139.0

### Minor Changes

- 8140b2c: Change the address of a site from Publish. The old address stays yours and sends visitors to the new one

### Patch Changes

- Updated dependencies [8140b2c]
  - @texivora/backend@0.102.0

## 0.138.0

### Minor Changes

- fb9f772: See what changed in a project, by whom and by which agent, on the new Activity screen

### Patch Changes

- Updated dependencies [fb9f772]
  - @texivora/backend@0.101.0
  - @texivora/kernel@0.70.0
  - @texivora/base-ui-plugin@0.6.2
  - @texivora/page-renderer@0.24.3
  - @texivora/queries@0.10.35
  - @texivora/theme-import@0.6.8
  - @texivora/icons-plugin@0.10.18
  - @texivora/home-plugin@0.1.4
  - @texivora/search-plugin@0.1.4
  - @texivora/studio-plugin@0.3.3
  - @texivora/tabs-plugin@0.2.4
  - @texivora/card-ui-plugin@0.1.4
  - @texivora/sidebar-ui-plugin@0.1.8
  - @texivora/workspace-plugin@0.6.2
  - @texivora/tab-link-plugin@0.1.9
  - @texivora/sidebar-plugin@0.4.3
  - @texivora/editor-plugin@0.9.4

## 0.137.0

### Minor Changes

- 593372f: Recover a page, or everything in an entry of Activity, as it was before or after

### Patch Changes

- Updated dependencies [593372f]
  - @texivora/backend@0.100.0

## 0.136.1

### Patch Changes

- 7428d6b: Activity names the agent whose theme you accepted, shows the images of a draft you discarded, and says when a draft gave a page another address. A page can be recovered from the entry that says it was deleted, and recovering the theme publishes the sites that do that on their own
- Updated dependencies [7428d6b]
  - @texivora/backend@0.99.1

## 0.136.0

### Minor Changes

- b1dee7f: Open an entry of Activity to see what it changed, before and after

### Patch Changes

- Updated dependencies [b1dee7f]
  - @texivora/backend@0.99.0
  - @texivora/kernel@0.69.1
  - @texivora/page-renderer@0.24.2
  - @texivora/queries@0.10.34
  - @texivora/theme-import@0.6.7
  - @texivora/icons-plugin@0.10.17

## 0.135.4

### Patch Changes

- 92c7740: Studio remembers the drafts of agents that you accept or discard, for the history of a project that comes next
- Updated dependencies [92c7740]
  - @texivora/backend@0.98.3

## 0.135.3

### Patch Changes

- dcc11d4: Studio shows what plugins will save before you add a new app that an agent built, and says when something was saved with the plugin since. An agent that may save by itself then leaves it to you
- Updated dependencies [dcc11d4]
  - @texivora/backend@0.98.2

## 0.135.2

### Patch Changes

- 0cad6d2: The plugins that come with Texivora say who made them in one place
- Updated dependencies [0cad6d2]
  - @texivora/backend@0.98.1
  - @texivora/base-ui-plugin@0.6.1
  - @texivora/card-ui-plugin@0.1.3
  - @texivora/core-plugin@0.10.1
  - @texivora/define-plugin@0.0.1
  - @texivora/editor-plugin@0.9.3
  - @texivora/home-plugin@0.1.3
  - @texivora/icons-plugin@0.10.16
  - @texivora/search-plugin@0.1.3
  - @texivora/sidebar-plugin@0.4.2
  - @texivora/sidebar-ui-plugin@0.1.7
  - @texivora/studio-plugin@0.3.2
  - @texivora/tab-link-plugin@0.1.8
  - @texivora/tabs-plugin@0.2.3
  - @texivora/theme-plugin@0.4.1
  - @texivora/workspace-plugin@0.6.1

## 0.135.1

### Patch Changes

- d60930e: The ⋯ menu closes when you open an entry with a middle click, and Domains leads nowhere until Studio knows whether it can connect them. A search title of only spaces counts as the one of the site
- Updated dependencies [d60930e]
  - @texivora/sidebar-plugin@0.4.1
  - @texivora/backend@0.98.0

## 0.135.0

### Minor Changes

- 55cd9c1: Agents can use what your plugins do, such as setting the title, icon and share image of a site or adding fonts. It waits in their draft until you accept it. The preview of SEO now shows what Home has of its own

### Patch Changes

- Updated dependencies [55cd9c1]
  - @texivora/backend@0.98.0
  - @texivora/workspace-plugin@0.6.0
  - @texivora/editor-plugin@0.9.2

## 0.134.0

### Minor Changes

- 2e01bae: Theme, Assets, Plugins and the screens of your site are in a menu beside the project's name. Releases, Domains, Redirects and SEO each have their own entry there and open in their own tab

### Patch Changes

- Updated dependencies [2e01bae]
  - @texivora/base-ui-plugin@0.6.0
  - @texivora/sidebar-plugin@0.4.0
  - @texivora/workspace-plugin@0.5.0
  - @texivora/home-plugin@0.1.2
  - @texivora/search-plugin@0.1.2
  - @texivora/studio-plugin@0.3.1
  - @texivora/tabs-plugin@0.2.2
  - @texivora/card-ui-plugin@0.1.2
  - @texivora/sidebar-ui-plugin@0.1.6
  - @texivora/backend@0.97.3
  - @texivora/editor-plugin@0.9.1
  - @texivora/tab-link-plugin@0.1.7

## 0.133.0

### Minor Changes

- 8aa33c8: Settings, SEO, fonts, roles and the right sidebar of the editor now show what you can change in the same way. A page also says whether its search title, description and share image are its own, with a button to inherit the site's

### Patch Changes

- Updated dependencies [8aa33c8]
  - @texivora/ui@0.12.4
  - @texivora/sidebar-plugin@0.3.3
  - @texivora/tab-link-plugin@0.1.6
  - @texivora/sidebar-ui-plugin@0.1.5
  - @texivora/backend@0.97.2

## 0.132.2

### Patch Changes

- ef751dd: Keep links on elements of plugins working with any CSS, show their hover in the preview, and say why one can't be saved
- Updated dependencies [ef751dd]
  - @texivora/backend@0.97.2
  - @texivora/page-renderer@0.24.1

## 0.132.1

### Patch Changes

- d217fd3: Address the reviews of the screens, settings pages and inspector sections of plugins
- Updated dependencies [d217fd3]
  - @texivora/backend@0.97.1
  - @texivora/editor-plugin@0.9.0
  - @texivora/sidebar-plugin@0.3.2
  - @texivora/theme-import@0.6.6

## 0.132.0

### Minor Changes

- bcdd975: Put what a plugin draws on a page, change its values and its CSS, and publish it

### Patch Changes

- Updated dependencies [bcdd975]
  - @texivora/backend@0.97.0
  - @texivora/editor-plugin@0.8.0
  - @texivora/kernel@0.69.0
  - @texivora/page-renderer@0.24.0
  - @texivora/queries@0.10.33
  - @texivora/theme-import@0.6.5
  - @texivora/icons-plugin@0.10.15

## 0.131.0

### Minor Changes

- 5b48d79: Let plugins put tools in the toolbar of the canvas, and make Studio's own a plugin

### Patch Changes

- Updated dependencies [5b48d79]
  - @texivora/editor-plugin@0.7.0
  - @texivora/backend@0.96.10

## 0.130.0

### Minor Changes

- 7d1182a: Let plugins bring pages of the settings, and make Studio's own a plugin

### Patch Changes

- Updated dependencies [7d1182a]
  - @texivora/base-ui-plugin@0.5.0
  - @texivora/studio-plugin@0.3.0
  - @texivora/home-plugin@0.1.1
  - @texivora/search-plugin@0.1.1
  - @texivora/tabs-plugin@0.2.1
  - @texivora/card-ui-plugin@0.1.1
  - @texivora/sidebar-ui-plugin@0.1.4
  - @texivora/tab-link-plugin@0.1.5
  - @texivora/sidebar-plugin@0.3.1
  - @texivora/backend@0.96.9

## 0.129.0

### Minor Changes

- 8395057: Let plugins put sections in the inspector, and make Studio's own a plugin

### Patch Changes

- Updated dependencies [8395057]
  - @texivora/editor-plugin@0.6.0
  - @texivora/backend@0.96.9

## 0.128.0

### Minor Changes

- bc92405: Make the Data screen and its place in the sidebar a plugin

### Patch Changes

- Updated dependencies [bc92405]
  - @texivora/sidebar-plugin@0.3.0

## 0.127.1

### Patch Changes

- 2071e3b: Keep Studio usable when its home screen or sidebar is turned off, open pages in a new tab with the chosen canvas size, and leave fonts that a text style replaced out of published sites
- Updated dependencies [2071e3b]
  - @texivora/kernel@0.68.4
  - @texivora/backend@0.96.8
  - @texivora/page-renderer@0.23.4
  - @texivora/queries@0.10.32
  - @texivora/theme-import@0.6.4
  - @texivora/icons-plugin@0.10.14

## 0.127.0

### Minor Changes

- 416b1f4: Let plugins bring whole screens of a project, and make Theme and Assets such plugins

### Patch Changes

- Updated dependencies [416b1f4]
  - @texivora/tabs-plugin@0.2.0
  - @texivora/theme-plugin@0.4.0
  - @texivora/sidebar-plugin@0.2.4
  - @texivora/tab-link-plugin@0.1.4
  - @texivora/backend@0.96.7

## 0.126.1

### Patch Changes

- 0d48441: Keep fonts that no text is drawn in out of published sites, and fix who can upload fonts, find releases and move entries in the sidebar
- Updated dependencies [0d48441]
  - @texivora/kernel@0.68.3
  - @texivora/sidebar-plugin@0.2.3
  - @texivora/tab-link-plugin@0.1.3
  - @texivora/backend@0.96.6
  - @texivora/page-renderer@0.23.3
  - @texivora/queries@0.10.31
  - @texivora/theme-import@0.6.3
  - @texivora/icons-plugin@0.10.13

## 0.126.0

### Minor Changes

- d9572f6: Make the home screen from plugins, and let them put screens in the bar on the left

### Patch Changes

- Updated dependencies [d9572f6]
  - @texivora/home-plugin@0.1.0
  - @texivora/search-plugin@0.1.0
  - @texivora/card-ui-plugin@0.1.0
  - @texivora/studio-plugin@0.2.0
  - @texivora/base-ui-plugin@0.4.0
  - @texivora/tabs-plugin@0.1.2
  - @texivora/sidebar-ui-plugin@0.1.3
  - @texivora/tab-link-plugin@0.1.2
  - @texivora/sidebar-plugin@0.2.2
  - @texivora/backend@0.96.5

## 0.125.0

### Minor Changes

- a96d8e8: Make the layout of Studio a plugin, and add a recovery screen where you can turn off a plugin that breaks Studio

### Patch Changes

- Updated dependencies [a96d8e8]
  - @texivora/sidebar-plugin@0.2.1
  - @texivora/tab-link-plugin@0.1.1
  - @texivora/base-ui-plugin@0.3.1
  - @texivora/sidebar-ui-plugin@0.1.2
  - @texivora/core-plugin@0.10.0
  - @texivora/backend@0.96.5
  - @texivora/home-plugin@0.0.4
  - @texivora/search-plugin@0.0.4
  - @texivora/studio-plugin@0.1.6
  - @texivora/tabs-plugin@0.1.1
  - @texivora/card-ui-plugin@0.0.4
  - @texivora/editor-plugin@0.5.4

## 0.124.0

### Minor Changes

- 6521a15: Arrange the entries in the sidebar of a project by dragging them

### Patch Changes

- Updated dependencies [6521a15]
  - @texivora/sidebar-plugin@0.2.0

## 0.123.0

### Minor Changes

- 0a53913: Let plugins put entries in the sidebar of a project and open them in tabs, and show Theme, Assets, Plugins and Releases there instead of in a menu

### Patch Changes

- Updated dependencies [0a53913]
  - @texivora/sidebar-plugin@0.1.0
  - @texivora/tabs-plugin@0.1.0
  - @texivora/tab-link-plugin@0.1.0
  - @texivora/base-ui-plugin@0.3.0
  - @texivora/core-plugin@0.9.0
  - @texivora/home-plugin@0.0.3
  - @texivora/search-plugin@0.0.3
  - @texivora/studio-plugin@0.1.5
  - @texivora/card-ui-plugin@0.0.3
  - @texivora/sidebar-ui-plugin@0.1.1
  - @texivora/backend@0.96.4
  - @texivora/editor-plugin@0.5.3

## 0.122.0

### Minor Changes

- e97eb71: Draw the sidebar of a project with interface plugins

### Patch Changes

- Updated dependencies [e97eb71]
  - @texivora/base-ui-plugin@0.2.0
  - @texivora/sidebar-ui-plugin@0.1.0
  - @texivora/home-plugin@0.0.2
  - @texivora/search-plugin@0.0.2
  - @texivora/studio-plugin@0.1.4
  - @texivora/tabs-plugin@0.0.2
  - @texivora/card-ui-plugin@0.0.2
  - @texivora/sidebar-plugin@0.0.4
  - @texivora/backend@0.96.3
  - @texivora/tab-link-plugin@0.0.4

## 0.121.0

### Minor Changes

- ed8e9d5: Give the SEO screen the same look as the other screens of a project, and only show the font buttons that someone can use

### Patch Changes

- Updated dependencies [ed8e9d5]
  - @texivora/base-ui-plugin@0.1.0
  - @texivora/backend@0.96.3
  - @texivora/core-plugin@0.8.1
  - @texivora/editor-plugin@0.5.2
  - @texivora/icons-plugin@0.10.12
  - @texivora/studio-plugin@0.1.3
  - @texivora/theme-plugin@0.3.1
  - @texivora/workspace-plugin@0.4.2
  - @texivora/home-plugin@0.0.1
  - @texivora/search-plugin@0.0.1
  - @texivora/tabs-plugin@0.0.1
  - @texivora/card-ui-plugin@0.0.1
  - @texivora/sidebar-ui-plugin@0.0.3
  - @texivora/tab-link-plugin@0.0.3
  - @texivora/sidebar-plugin@0.0.3

## 0.120.2

### Patch Changes

- 0821397: Sites only get the files of fonts that their own pages use, and publish again
  when one of those gets other files. Fonts from the catalog come with all of
  their languages, or can't be added. Page settings show the address that a page
  is really published at.
- Updated dependencies [0821397]
  - @texivora/backend@0.96.2
  - @texivora/kernel@0.68.2
  - @texivora/theme-import@0.6.2
  - @texivora/ui@0.12.3
  - @texivora/page-renderer@0.23.2
  - @texivora/queries@0.10.30
  - @texivora/icons-plugin@0.10.11
  - @texivora/tab-link-plugin@0.0.2
  - @texivora/sidebar-ui-plugin@0.0.2
  - @texivora/sidebar-plugin@0.0.2

## 0.120.1

### Patch Changes

- a7ae973: Say when saved SEO settings still have to be published, reach domains from the Publish dialog of a new site, and keep what a missing plugin set on a page when someone saves it.
- Updated dependencies [a7ae973]
  - @texivora/backend@0.96.1
  - @texivora/kernel@0.68.1
  - @texivora/page-renderer@0.23.1
  - @texivora/queries@0.10.29
  - @texivora/theme-import@0.6.1
  - @texivora/icons-plugin@0.10.10

## 0.120.0

### Minor Changes

- b612aed: Add fonts to a project, from a catalog of more than 3,000 open ones or your own files, and use them in text styles and on pages. Published sites serve the fonts themselves.

### Patch Changes

- Updated dependencies [b612aed]
  - @texivora/backend@0.96.0
  - @texivora/kernel@0.68.0
  - @texivora/page-renderer@0.23.0
  - @texivora/theme-import@0.6.0
  - @texivora/core-plugin@0.8.0
  - @texivora/theme-plugin@0.3.0
  - @texivora/editor-plugin@0.5.1
  - @texivora/icons-plugin@0.10.9
  - @texivora/studio-plugin@0.1.2
  - @texivora/workspace-plugin@0.4.1
  - @texivora/queries@0.10.28

## 0.119.1

### Patch Changes

- a8352f3: The previews of a page's search result and shared link show the address that a new page will get, and the Page URL field does too once it is empty.

## 0.119.0

### Minor Changes

- 5dd7e4f: Each page can have its own share image, next to its title and description, with previews of the search result and the shared link. Pages without one show the share image of their site.

### Patch Changes

- Updated dependencies [5dd7e4f]
  - @texivora/backend@0.95.0
  - @texivora/kernel@0.67.0
  - @texivora/page-renderer@0.22.0
  - @texivora/core-plugin@0.7.0
  - @texivora/editor-plugin@0.5.0
  - @texivora/workspace-plugin@0.4.0
  - @texivora/queries@0.10.27
  - @texivora/theme-import@0.5.24
  - @texivora/icons-plugin@0.10.8

## 0.118.2

### Patch Changes

- 204a26c: Say why a site did not go live after a plugin saved something, connect domains before the first publish, show a plugin's own loading state at once, and let the text around a locked link change.
- Updated dependencies [204a26c]
  - @texivora/backend@0.94.2
  - @texivora/kernel@0.66.2
  - @texivora/page-renderer@0.21.2
  - @texivora/queries@0.10.26
  - @texivora/theme-import@0.5.23
  - @texivora/icons-plugin@0.10.7

## 0.118.1

### Patch Changes

- 6eb67f7: Pages with hidden groups can be saved again, and hiding the home page no longer changes how the rest of an app works.
- Updated dependencies [6eb67f7]
  - @texivora/kernel@0.66.1
  - @texivora/backend@0.94.1
  - @texivora/page-renderer@0.21.1
  - @texivora/queries@0.10.25
  - @texivora/theme-import@0.5.22
  - @texivora/icons-plugin@0.10.6

## 0.118.0

### Minor Changes

- e16a887: A site can have its own title, description, icon and share image, and can ask search engines to leave it out. The new SEO plugin brings a screen for this beside the releases of a site.

### Patch Changes

- Updated dependencies [e16a887]
  - @texivora/backend@0.94.0
  - @texivora/kernel@0.66.0
  - @texivora/page-renderer@0.21.0
  - @texivora/core-plugin@0.6.0
  - @texivora/workspace-plugin@0.3.0
  - @texivora/queries@0.10.24
  - @texivora/theme-import@0.5.21
  - @texivora/icons-plugin@0.10.5
  - @texivora/editor-plugin@0.4.2

## 0.117.0

### Minor Changes

- 8b503cc: A role works with only one of its actions: someone who may only publish can publish a site with collections, and someone who may only choose its address finds its domains. Taking away access also stops what someone is doing at that moment, and drafts of items stay hidden when a role changes while they are read. A lock on links tells the same words in two places apart, one on texts lets a list change its spacing, and one on a copy lets its component change what the copy doesn't show.

### Patch Changes

- Updated dependencies [8b503cc]
  - @texivora/backend@0.93.0
  - @texivora/kernel@0.65.0
  - @texivora/editor-plugin@0.4.1
  - @texivora/page-renderer@0.20.9
  - @texivora/queries@0.10.23
  - @texivora/theme-import@0.5.20
  - @texivora/icons-plugin@0.10.4

## 0.116.0

### Minor Changes

- 3af630c: The owner of a workspace can hide a page, or an element of one, from a role. People with that role, and their agents, don't see it in Studio, and it stays when they save.

### Patch Changes

- Updated dependencies [3af630c]
  - @texivora/backend@0.92.0
  - @texivora/kernel@0.64.0
  - @texivora/editor-plugin@0.4.0
  - @texivora/page-renderer@0.20.8
  - @texivora/queries@0.10.22
  - @texivora/theme-import@0.5.19
  - @texivora/icons-plugin@0.10.3

## 0.115.0

### Minor Changes

- 73e3c6c: Lock an element so that others can change the page around it, but not the element. The owner of a workspace chooses what the lock keeps: everything, or only its text, colors, size, position or links. Agents that work for others keep to it too.

### Patch Changes

- Updated dependencies [73e3c6c]
  - @texivora/backend@0.91.0
  - @texivora/kernel@0.63.0
  - @texivora/core-plugin@0.5.0
  - @texivora/editor-plugin@0.3.0
  - @texivora/page-renderer@0.20.7
  - @texivora/queries@0.10.21
  - @texivora/theme-import@0.5.18
  - @texivora/icons-plugin@0.10.2

## 0.114.0

### Minor Changes

- f5f15ea: The owner of a workspace can make roles of their own, which say exactly what someone can do in the projects they share.

### Patch Changes

- Updated dependencies [f5f15ea]
  - @texivora/backend@0.90.0
  - @texivora/kernel@0.62.0
  - @texivora/core-plugin@0.4.0
  - @texivora/workspace-plugin@0.2.0
  - @texivora/page-renderer@0.20.6
  - @texivora/queries@0.10.20
  - @texivora/theme-import@0.5.17
  - @texivora/icons-plugin@0.10.1
  - @texivora/editor-plugin@0.2.3

## 0.113.2

### Patch Changes

- 3a4b0e4: Plugins that projects can install get their next version by themselves, from what changed in them.
- Updated dependencies [3a4b0e4]
  - @texivora/backend@0.89.3
  - @texivora/icons-plugin@0.10.0

## 0.113.1

### Patch Changes

- 30ff1bb: Plugins are defined with plain objects, and their views can use the queries and actions of every plugin they build on.
- Updated dependencies [30ff1bb]
  - @texivora/backend@0.89.2
  - @texivora/core-plugin@0.3.0
  - @texivora/editor-plugin@0.2.2
  - @texivora/studio-plugin@0.1.1
  - @texivora/theme-plugin@0.2.1
  - @texivora/workspace-plugin@0.1.1
  - @texivora/icons-plugin@0.9.12

## 0.113.0

### Minor Changes

- bb1b170: The settings show which version of Studio is running, with a button that checks for a newer one.

### Patch Changes

- Updated dependencies [bb1b170]
  - @texivora/ui@0.12.2
  - @texivora/core-plugin@0.2.0
  - @texivora/studio-plugin@0.1.0
  - @texivora/tab-link-plugin@0.0.1
  - @texivora/sidebar-ui-plugin@0.0.1
  - @texivora/backend@0.89.1
  - @texivora/editor-plugin@0.2.1
  - @texivora/sidebar-plugin@0.0.1

## 0.112.6

### Patch Changes

- a4ba3ef: What people can do in a project is listed by the plugins that offer it.
- Updated dependencies [a4ba3ef]
  - @texivora/core-plugin@0.1.1
  - @texivora/backend@0.89.0
  - @texivora/kernel@0.61.0
  - @texivora/workspace-plugin@0.1.0
  - @texivora/editor-plugin@0.2.0
  - @texivora/theme-plugin@0.2.0
  - @texivora/page-renderer@0.20.5
  - @texivora/queries@0.10.19
  - @texivora/theme-import@0.5.16
  - @texivora/icons-plugin@0.9.11

## 0.112.5

### Patch Changes

- 21ff059: A plugin of a workspace can decide what people can't do in its projects.
- Updated dependencies [21ff059]
  - @texivora/backend@0.88.0
  - @texivora/core-plugin@0.1.0
  - @texivora/editor-plugin@0.1.3

## 0.112.4

### Patch Changes

- 5cf1175: The backend runs the server code of any plugin that comes with Texivora, without code for each one.
- Updated dependencies [5cf1175]
  - @texivora/backend@0.87.0

## 0.112.3

### Patch Changes

- 3f44e5b: Notes finds and saves its own notes, so the backend no longer needs code for that.
- Updated dependencies [3f44e5b]
  - @texivora/backend@0.86.3
  - @texivora/editor-plugin@0.1.2
  - @texivora/theme-plugin@0.1.2
  - @texivora/icons-plugin@0.9.10

## 0.112.2

### Patch Changes

- b427e99: Notes names each thing that people can do with it, such as writing notes, so that roles can allow them one by one later.
- Updated dependencies [b427e99]
  - @texivora/backend@0.86.2
  - @texivora/icons-plugin@0.9.9

## 0.112.1

### Patch Changes

- 88821e1: Every operation names the action it is, such as editing pages or publishing a site. What each role can do stays the same.
- Updated dependencies [88821e1]
  - @texivora/backend@0.86.1
  - @texivora/kernel@0.60.0
  - @texivora/page-renderer@0.20.4
  - @texivora/queries@0.10.18
  - @texivora/theme-import@0.5.15
  - @texivora/icons-plugin@0.9.8

## 0.112.0

### Minor Changes

- fd4a578: Install a plugin in all projects of a workspace at once, also in those you make later.

### Patch Changes

- Updated dependencies [fd4a578]
  - @texivora/backend@0.86.0
  - @texivora/kernel@0.59.1
  - @texivora/page-renderer@0.20.3
  - @texivora/queries@0.10.17
  - @texivora/theme-import@0.5.14
  - @texivora/icons-plugin@0.9.7

## 0.111.1

### Patch Changes

- Updated dependencies [d94f1a8]
  - @texivora/backend@0.85.1

## 0.111.0

### Minor Changes

- a95d6f2: See who belongs to a workspace in its settings, with the projects and roles each person has, and remove someone from all of them at once.

### Patch Changes

- Updated dependencies [a95d6f2]
  - @texivora/backend@0.85.0

## 0.110.2

### Patch Changes

- b36497c: Let plugins build on each other. Theme toggle now uses the color scheme that the new Theme plugin offers, and the place for actions that the new Editor plugin offers. Projects that have it keep it as it is.
- Updated dependencies [b36497c]
  - @texivora/backend@0.84.2
  - @texivora/icons-plugin@0.9.6

## 0.110.1

### Patch Changes

- fc1f26a: Refuse an open icon pack when none of its icons can be used, and say that icons can be left out because they are too large.
- Updated dependencies [fc1f26a]
  - @texivora/backend@0.84.1

## 0.110.0

### Minor Changes

- c658cd1: See in the notifications what an agent saved by itself: a theme, an app or a plugin, with the names of what changed and what the agent says you asked for. A pop-up says so while you are in Studio, which shows the new version. A page you have open stays as it is until you open it again.

### Patch Changes

- Updated dependencies [c658cd1]
  - @texivora/backend@0.84.0
  - @texivora/theme-import@0.5.13

## 0.109.1

### Patch Changes

- Updated dependencies [ff0661a]
  - @texivora/theme-import@0.5.12
  - @texivora/backend@0.83.1

## 0.109.0

### Minor Changes

- c987afe: Let an agent save its own drafts, when you ask it to or chose so in Settings. What it deletes from a project, what your visitors would see at once, and what would replace newer work of yours still wait for you, and it never publishes a site.

### Patch Changes

- Updated dependencies [c987afe]
  - @texivora/backend@0.83.0
  - @texivora/kernel@0.59.0
  - @texivora/page-renderer@0.20.2
  - @texivora/queries@0.10.16
  - @texivora/theme-import@0.5.11
  - @texivora/icons-plugin@0.9.5

## 0.108.1

### Patch Changes

- Updated dependencies [ebe556c]
  - @texivora/icons-plugin@0.9.4
  - @texivora/backend@0.82.1

## 0.108.0

### Minor Changes

- 30d429a: Choose how much agents do by themselves: always make drafts, make drafts unless you say otherwise, or work directly. Each workspace and project can have its own choice.

### Patch Changes

- Updated dependencies [30d429a]
  - @texivora/backend@0.82.0
  - @texivora/kernel@0.58.0
  - @texivora/page-renderer@0.20.1
  - @texivora/queries@0.10.15
  - @texivora/theme-import@0.5.10
  - @texivora/icons-plugin@0.9.3

## 0.107.0

### Minor Changes

- d6a6726: Let visitors switch your site between light and dark. Install the Theme toggle plugin, then choose "Toggle theme" as the action of any element.

### Patch Changes

- Updated dependencies [d6a6726]
  - @texivora/backend@0.81.0
  - @texivora/kernel@0.57.0
  - @texivora/page-renderer@0.20.0
  - @texivora/icons-plugin@0.9.2
  - @texivora/queries@0.10.14
  - @texivora/theme-import@0.5.9

## 0.106.1

### Patch Changes

- 89dfb62: See everything an agent's app adds before you accept it. A deletion that shows up while you review starts unchecked, and redirects can no longer lead visitors in circles until you publish.
- Updated dependencies [89dfb62]
  - @texivora/backend@0.80.2
  - @texivora/kernel@0.56.6
  - @texivora/page-renderer@0.19.13
  - @texivora/icons-plugin@0.9.1
  - @texivora/ui@0.12.1
  - @texivora/queries@0.10.13
  - @texivora/theme-import@0.5.8

## 0.106.0

### Minor Changes

- 2114d34: Find icons in one list across all your packs. More of them load as you scroll, you can choose which packs to look in, and a button clears the search.

### Patch Changes

- Updated dependencies [2114d34]
  - @texivora/ui@0.12.0
  - @texivora/icons-plugin@0.9.0
  - @texivora/backend@0.80.1

## 0.105.0

### Minor Changes

- 0b8f9eb: An agent can find plugins and add them to a project, such as the icon pack it needs for your site.

### Patch Changes

- Updated dependencies [0b8f9eb]
  - @texivora/backend@0.80.0
  - @texivora/kernel@0.56.5
  - @texivora/icons-plugin@0.8.0
  - @texivora/page-renderer@0.19.12
  - @texivora/queries@0.10.12
  - @texivora/theme-import@0.5.7

## 0.104.0

### Minor Changes

- 66f9ee5: Add only the pages you want from an app that an agent built. The others stay in its draft, where your agent can keep working on them.

### Patch Changes

- Updated dependencies [66f9ee5]
  - @texivora/backend@0.79.0

## 0.103.1

### Patch Changes

- 290a262: Accepting an agent's changes holds back redirects that lead to a page that is not live yet through other redirects, and no longer warns about values of items that are deleted too.
- Updated dependencies [290a262]
  - @texivora/backend@0.78.5
  - @texivora/kernel@0.56.4
  - @texivora/page-renderer@0.19.11
  - @texivora/queries@0.10.11
  - @texivora/theme-import@0.5.6
  - @texivora/icons-plugin@0.7.1

## 0.103.0

### Minor Changes

- 042e451: What agents made waits for you at the top of the project sidebar. See who works on it and whether they are done, and accept all or some of it, or discard it, right there.

## 0.102.4

### Patch Changes

- 9ea3c47: Show what an agent changes in an open draft as it happens, underline a link only up to its last word on each line, and center what is in a row with a minimum height.
- Updated dependencies [9ea3c47]
  - @texivora/backend@0.78.4
  - @texivora/page-renderer@0.19.10

## 0.102.3

### Patch Changes

- 6092820: An icon pack says itself what can change about it, its icons included, and is edited in one way.
- Updated dependencies [6092820]
  - @texivora/backend@0.78.3
  - @texivora/icons-plugin@0.7.0

## 0.102.2

### Patch Changes

- @texivora/backend@0.78.2

## 0.102.1

### Patch Changes

- 64a1f30: The review of an agent's changes is more accurate: deleted items and emptied values are gone from the preview, warnings follow what you choose, and items that someone saved or published meanwhile ask for another look. A redirect that works is no longer changed to a page that is not live yet.
- Updated dependencies [64a1f30]
  - @texivora/backend@0.78.1
  - @texivora/kernel@0.56.3
  - @texivora/page-renderer@0.19.9
  - @texivora/queries@0.10.10
  - @texivora/theme-import@0.5.5
  - @texivora/icons-plugin@0.6.7

## 0.102.0

### Minor Changes

- e17856e: An agent can change the redirects of an app you already have, and rename it. You see each redirect and the name before and after, and accept them with the other changes or by themselves.

### Patch Changes

- Updated dependencies [e17856e]
  - @texivora/backend@0.78.0
  - @texivora/kernel@0.56.2
  - @texivora/page-renderer@0.19.8
  - @texivora/queries@0.10.9
  - @texivora/theme-import@0.5.4
  - @texivora/icons-plugin@0.6.6

## 0.101.0

### Minor Changes

- c77c647: An agent can delete pages, components, collections, items, variables and images. You see what goes before you accept, and nothing that something else still uses can be deleted.

### Patch Changes

- Updated dependencies [c77c647]
  - @texivora/backend@0.77.0

## 0.100.1

### Patch Changes

- 4fef450: Adding a field to a collection, or putting its fields in another order, no longer breaks the variables that show all of its fields. The warning before a field changes its type counts each item once.
- Updated dependencies [4fef450]
  - @texivora/backend@0.76.1
  - @texivora/queries@0.10.8

## 0.100.0

### Minor Changes

- 4fef450: An agent can change the name, address and fields of collections you already have. You see each field before and after, and which values would be emptied, before you accept.

### Patch Changes

- Updated dependencies [4fef450]
  - @texivora/backend@0.76.0

## 0.99.0

### Minor Changes

- eade78e: An agent can change the items of collections you already have, add new ones, and show or hide them on your sites. You see each value before and after, and accept them one by one.

### Patch Changes

- Updated dependencies [eade78e]
  - @texivora/backend@0.75.0

## 0.98.2

### Patch Changes

- 1965b8d: Fixed deleting or publishing an item right after it was saved, which was sometimes refused because the page still had the version before.

## 0.98.1

### Patch Changes

- 567073b: Accepting an agent's changes to an app that publishes by itself stays within what Cloudflare's free plan allows.
- Updated dependencies [567073b]
  - @texivora/backend@0.74.1

## 0.98.0

### Minor Changes

- 7d60635: An agent can change the variables of an app you already have, such as which posts a list shows and in what order. You see what each one read before, and the first page that shows it.

### Patch Changes

- Updated dependencies [7d60635]
  - @texivora/backend@0.74.0
  - @texivora/kernel@0.56.1
  - @texivora/page-renderer@0.19.7
  - @texivora/queries@0.10.7
  - @texivora/theme-import@0.5.3
  - @texivora/icons-plugin@0.6.5

## 0.97.0

### Minor Changes

- 194778f: An agent can change the components of an app you already have, such as its header. You see each one before and after, which pages show it, and accept it together with the changed pages or by itself.

### Patch Changes

- Updated dependencies [194778f]
  - @texivora/backend@0.73.0
  - @texivora/kernel@0.56.0
  - @texivora/page-renderer@0.19.6
  - @texivora/queries@0.10.6
  - @texivora/theme-import@0.5.2
  - @texivora/icons-plugin@0.6.4

## 0.96.0

### Minor Changes

- eda5969: An agent can change the pages of an app you already have. You see each page before and after, with a list of what is different, and accept all pages or only the ones you want.

### Patch Changes

- Updated dependencies [eda5969]
  - @texivora/backend@0.72.0
  - @texivora/kernel@0.55.0
  - @texivora/page-renderer@0.19.5
  - @texivora/queries@0.10.5
  - @texivora/theme-import@0.5.1
  - @texivora/icons-plugin@0.6.3

## 0.95.0

### Minor Changes

- 894a9cc: Theme changes from an agent open in a review that shows each one before and after, and you accept all of them or only the ones you want.

### Patch Changes

- Updated dependencies [894a9cc]
  - @texivora/theme-import@0.5.0
  - @texivora/backend@0.71.1

## 0.94.0

### Minor Changes

- 700691a: Studio tells you when an agent proposed a theme or built an app, shows what it changes, and lets you review or discard it from the pop-up, the notifications and the Theme page.

### Patch Changes

- Updated dependencies [700691a]
  - @texivora/backend@0.71.0
  - @texivora/theme-import@0.4.0

## 0.93.0

### Minor Changes

- 7dca84f: Notices, statuses and labels have colors that say what they mean: green for done, blue for news, amber for a warning and red for an error.

### Patch Changes

- Updated dependencies [7dca84f]
  - @texivora/ui@0.11.0

## 0.92.0

### Minor Changes

- 4882c18: The project sidebar expands only the app you're in, lists a Backend's collections directly, and keeps Not found and Error in a System pages group.

## 0.91.0

### Minor Changes

- 5fc6a3d: Theme, Assets, Plugins and Releases moved from the project sidebar to a menu next to the project's name. Each app in the sidebar says which type of app it is when you point at it.

## 0.90.1

### Patch Changes

- @texivora/backend@0.70.4

## 0.90.0

### Minor Changes

- be69612: A plugin's page says who made the plugin and who made its icons. Texivora made the plugins of open icon packs.

### Patch Changes

- Updated dependencies [be69612]
  - @texivora/backend@0.70.3
  - @texivora/icons-plugin@0.6.2

## 0.89.5

### Patch Changes

- @texivora/backend@0.70.2

## 0.89.4

### Patch Changes

- 732b2c6: A plugin says itself what its owner can edit, and every plugin is edited in the same form.
- Updated dependencies [732b2c6]
  - @texivora/backend@0.70.1
  - @texivora/icons-plugin@0.6.1

## 0.89.3

### Patch Changes

- 8a074d6: Smaller parts of Studio keep their shape while they load too: the image and icon pickers, publishing, a collection's item, a variable and its query, sharing, projects and workspaces.

## 0.89.2

### Patch Changes

- 6d2c2e4: Theme, Assets, Releases, Domains, Redirects and drafts keep their shape while they load, instead of showing a spinner. Every image in the library is now shown in a card of the same height.

## 0.89.1

### Patch Changes

- dfcde86: The Plugins page and the page of a plugin keep their shape while they load, instead of showing a spinner. Going to Plugins while another screen is still loading no longer shows an error.

## 0.89.0

### Minor Changes

- 1000494: Right-click a plugin to open, install, remove, edit or delete it. Plugins show the picture of who makes them, or an icon they bring, and each can be open in a tab of its own.

## 0.88.0

### Minor Changes

- d74261f: The **Plugins** page lists every open icon pack there is, to search and install in one place. While one installs, its card shows how far it is and a button to cancel. **Upload icons** opens beside the list. Lucide and Simple Icons are now installed like any other pack, and projects that have them keep them.

### Patch Changes

- Updated dependencies [d74261f]
  - @texivora/backend@0.70.0
  - @texivora/icons-plugin@0.6.0

## 0.87.1

### Patch Changes

- 16a3aa4: Everything Studio knows about icon packs now comes from one icons plugin.
- Updated dependencies [16a3aa4]
  - @texivora/backend@0.69.1
  - @texivora/icons-plugin@0.5.0

## 0.87.0

### Minor Changes

- bc7ee94: The bar below the tabs shows what the open screen can do, instead of the canvas's buttons everywhere. On Plugins it has the search, the filters and Add icon pack, and Ctrl or Cmd with F goes to the search there and in a collection. The bar is complete while a screen loads: only what acts on the screen is disabled until then.

## 0.86.0

### Minor Changes

- a03aca5: The owner of a workspace can change the icons of a pack they uploaded: add or replace icons with SVG files, and remove others. Every project that has the pack gets the new icons, and an icon that a page still shows can't be removed.

### Patch Changes

- Updated dependencies [a03aca5]
  - @texivora/backend@0.69.0
  - @texivora/kernel@0.54.0
  - @texivora/icons@0.4.1
  - @texivora/page-renderer@0.19.4
  - @texivora/queries@0.10.4
  - @texivora/theme-import@0.3.13

## 0.85.0

### Minor Changes

- a53c9b4: The owner of a workspace can edit the plugins they added: the name, the description, who made the icons and their license. They can also choose which projects can use a plugin, instead of all of them.

### Patch Changes

- Updated dependencies [a53c9b4]
  - @texivora/backend@0.68.0

## 0.84.2

### Patch Changes

- 512a695: A project shows as soon as you click it, and its editor fills in right after.

## 0.84.1

### Patch Changes

- 702fc99: Links to a project go straight to its first page, so opening one no longer passes through two other addresses.

## 0.84.0

### Minor Changes

- 7310947: The owner of a workspace can turn a folder of SVG files into an icon pack, under **Plugins**. It shows how the icons will look first, and which files can't be used.

### Patch Changes

- Updated dependencies [7310947]
  - @texivora/icons@0.4.0
  - @texivora/backend@0.67.1

## 0.83.1

### Patch Changes

- 0f7d741: Typing a page's name or address no longer redraws the canvas, and a page's design is no longer copied around as you edit.

## 0.83.0

### Minor Changes

- d408878: The owner of a workspace can add any open icon pack under **Plugins**, from a list of more than 200. All projects in the workspace can install it.

### Patch Changes

- Updated dependencies [d408878]
  - @texivora/backend@0.67.0
  - @texivora/icons@0.3.0
  - @texivora/kernel@0.53.0
  - @texivora/page-renderer@0.19.3
  - @texivora/queries@0.10.3
  - @texivora/theme-import@0.3.12

## 0.82.0

### Minor Changes

- 2473a77: An agent that moves a website can send its old addresses to the new ones. The redirects wait in the draft, and the site gets them when you add the app to the project.

### Patch Changes

- Updated dependencies [2473a77]
  - @texivora/backend@0.66.0
  - @texivora/kernel@0.52.1
  - @texivora/icons@0.2.15
  - @texivora/page-renderer@0.19.2
  - @texivora/queries@0.10.2
  - @texivora/theme-import@0.3.11

## 0.81.0

### Minor Changes

- 0d80a99: Sites have **Redirects**, beside Releases. They send an old address, or everything below one, to a new one, so old links keep working after a site moves.

### Patch Changes

- Updated dependencies [0d80a99]
  - @texivora/backend@0.65.0
  - @texivora/kernel@0.52.0
  - @texivora/icons@0.2.14
  - @texivora/page-renderer@0.19.1
  - @texivora/queries@0.10.1
  - @texivora/theme-import@0.3.10

## 0.80.0

### Minor Changes

- 23b1745: Collections have a new kind of field, **Formatted text**. It holds Markdown, and pages show it as an article with headings, lists, quotes, tables, code and links.

### Patch Changes

- Updated dependencies [23b1745]
  - @texivora/backend@0.64.0
  - @texivora/kernel@0.51.0
  - @texivora/page-renderer@0.19.0
  - @texivora/queries@0.10.0
  - @texivora/icons@0.2.13
  - @texivora/theme-import@0.3.9

## 0.79.0

### Minor Changes

- 909636a: A page's address can have several parts, such as `work/notes`. So can the address that the pages of a collection's items start with.

### Patch Changes

- Updated dependencies [909636a]
  - @texivora/backend@0.63.0
  - @texivora/kernel@0.50.0
  - @texivora/page-renderer@0.18.7
  - @texivora/icons@0.2.12
  - @texivora/queries@0.9.20
  - @texivora/theme-import@0.3.8

## 0.78.1

### Patch Changes

- 3577e4f: Studio itself opens faster the first time you visit it, because it downloads less code before it shows.

## 0.78.0

### Minor Changes

- 75aaa57: A project shows right after you click it, even on a slow connection. Its sidebar and header appear at once, and the page follows as soon as it has loaded.

## 0.77.0

### Minor Changes

- 32eb031: Projects open much faster. Studio gets a project ready when you point at it, so it is there when you click, and moving between screens no longer waits for the server to check who you are.

### Patch Changes

- Updated dependencies [32eb031]
  - @texivora/backend@0.62.0

## 0.76.0

### Minor Changes

- 4ea107e: An app that an agent builds comes with its images. The agent takes them from a website or uploads the files it works with. They join your library when you add the app to the project, and are deleted if you discard it.

### Patch Changes

- Updated dependencies [4ea107e]
  - @texivora/backend@0.61.0
  - @texivora/kernel@0.49.6
  - @texivora/icons@0.2.11
  - @texivora/page-renderer@0.18.6
  - @texivora/queries@0.9.19
  - @texivora/theme-import@0.3.7

## 0.75.0

### Minor Changes

- 174a20e: An app that an agent builds comes with its content. Posts, projects or team members go into collections with their items, with lists that show them and a page for each one, and you edit them in Studio like any other.

### Patch Changes

- Updated dependencies [174a20e]
  - @texivora/backend@0.60.0
  - @texivora/kernel@0.49.5
  - @texivora/icons@0.2.10
  - @texivora/page-renderer@0.18.5
  - @texivora/queries@0.9.18
  - @texivora/theme-import@0.3.6

## 0.74.0

### Minor Changes

- 262a9a1: An app that an agent builds comes with components. Its header, footer and cards are each made once and used everywhere, so you change them in one place.

### Patch Changes

- Updated dependencies [262a9a1]
  - @texivora/backend@0.59.0
  - @texivora/kernel@0.49.4
  - @texivora/icons@0.2.9
  - @texivora/page-renderer@0.18.4
  - @texivora/queries@0.9.17
  - @texivora/theme-import@0.3.5

## 0.73.0

### Minor Changes

- 9aaec66: A connected agent can build a new app for you. Describe the site, or have it rebuild one you already have, and it makes the pages in a draft. You open the draft in Studio, click through it like a real site, and add it to your project or discard it. Nothing is published until you do that yourself.

### Patch Changes

- Updated dependencies [9aaec66]
  - @texivora/backend@0.58.0
  - @texivora/kernel@0.49.3
  - @texivora/icons@0.2.8
  - @texivora/page-renderer@0.18.3
  - @texivora/queries@0.9.16
  - @texivora/theme-import@0.3.4

## 0.72.1

### Patch Changes

- 5dd9bef: Keep new apps that an agent builds in a draft on the server, until the person accepts them.
- Updated dependencies [5dd9bef]
  - @texivora/backend@0.57.1
  - @texivora/kernel@0.49.2
  - @texivora/icons@0.2.7
  - @texivora/page-renderer@0.18.2
  - @texivora/queries@0.9.15
  - @texivora/theme-import@0.3.3

## 0.72.0

### Minor Changes

- 93c9e07: You can connect Claude on claude.ai and in its apps, not only Claude Code and Codex. If you try an agent that Texivora does not work with yet, a page says so and names the ones that do.

### Patch Changes

- Updated dependencies [93c9e07]
  - @texivora/backend@0.57.0

## 0.71.0

### Minor Changes

- 227881f: A connected agent sees a page on a phone, a tablet and a laptop at once, instead of asking for each. When the browser that takes the screenshots is busy, Studio waits for it, so the agent does not have to try again.

### Patch Changes

- Updated dependencies [227881f]
  - @texivora/backend@0.56.0
  - @texivora/kernel@0.49.1
  - @texivora/page-renderer@0.18.1
  - @texivora/icons@0.2.6
  - @texivora/queries@0.9.14
  - @texivora/theme-import@0.3.2

## 0.70.0

### Minor Changes

- 705b1f0: A connected agent can look at your pages. It takes a screenshot of a page on a phone, a tablet or a laptop, as visitors would see it, and is told about text that is cut off, overlaps or is hard to read. Ask it what to fix on a page, or have it try a theme on one before it proposes it.

### Patch Changes

- Updated dependencies [705b1f0]
  - @texivora/backend@0.55.0
  - @texivora/kernel@0.49.0
  - @texivora/page-renderer@0.18.0
  - @texivora/icons@0.2.5
  - @texivora/queries@0.9.13
  - @texivora/theme-import@0.3.1

## 0.69.0

### Minor Changes

- 3d7ff7d: Tell your agent what your theme should look like. **For your agent** now asks for it in your own words: describe a look, name a website you like, point to your code, or mix them. Your agent reads a website's real colors, fonts and corners through Texivora, and asks you when you leave it open.

### Patch Changes

- Updated dependencies [3d7ff7d]
  - @texivora/backend@0.54.0

## 0.68.0

### Minor Changes

- c8932ae: A connected agent can read your projects: their pages, components, variables and collections, as short outlines with any part in full. It also gets a guide to how Texivora works, so you can ask it how a page is built or where its content comes from. It still changes nothing without your review.

### Patch Changes

- Updated dependencies [c8932ae]
  - @texivora/backend@0.53.0

## 0.67.0

### Minor Changes

- f74b01e: Have your agent make the theme. Choose **For your agent** when you import a theme, and paste the prompt into Claude Code or Codex. The theme opens for review as soon as your agent is done.

### Patch Changes

- Updated dependencies [f74b01e]
  - @texivora/backend@0.52.0

## 0.66.0

### Minor Changes

- 6a2b0db: A connected agent can read a project's theme, check one and propose one. It gives you an address that opens its proposal in the theme import steps, where you choose what to take. Nothing changes until you save.

### Patch Changes

- Updated dependencies [6a2b0db]
  - @texivora/backend@0.51.0
  - @texivora/kernel@0.48.0
  - @texivora/theme-import@0.3.0
  - @texivora/icons@0.2.4
  - @texivora/page-renderer@0.17.5
  - @texivora/queries@0.9.12

## 0.65.0

### Minor Changes

- 578359a: Connect Claude Code or Codex to Texivora. Your agent asks for access in the browser, you choose whether to allow it, and it can then list the projects you design in. Settings has a new Agents section to connect one and to disconnect it again.

### Patch Changes

- Updated dependencies [578359a]
  - @texivora/backend@0.50.0

## 0.64.2

### Patch Changes

- ff138b2: Studio moves to version 4.8 of its layout library.

## 0.64.1

### Patch Changes

- 9c37843: A link to a site's releases or domains takes someone who cannot design to the project instead of an error.

## 0.64.0

### Minor Changes

- 80263f3: A plugin's page links to its website as well as its source code, each with an icon.

### Patch Changes

- Updated dependencies [80263f3]
  - @texivora/backend@0.49.0

## 0.63.0

### Minor Changes

- cfe6171: Publish opens a small popover instead of a long dialog. A site's domains have a page of their own next to its releases, where Unpublish is now.

## 0.62.0

### Minor Changes

- f6a23ac: Connect a custom domain with one DNS record. Studio names the provider's own fields and finds the record by itself.

### Patch Changes

- Updated dependencies [f6a23ac]
  - @texivora/backend@0.48.0
  - @texivora/kernel@0.47.0
  - @texivora/page-renderer@0.17.4
  - @texivora/queries@0.9.11
  - @texivora/theme-import@0.2.9

## 0.61.2

### Patch Changes

- ee2c2b7: The Publish dialog leaves out custom domains where they are not set up, and the server logs which settings are missing.
- Updated dependencies [ee2c2b7]
  - @texivora/backend@0.47.1

## 0.61.1

### Patch Changes

- 2bf96ff: A link to a collection that no longer exists answers as not found, beside the other collections.

## 0.61.0

### Minor Changes

- 920f89c: Plugins show their own icon, or their initials, in the list and on their page, and their page links to the source code of what they bring.

### Patch Changes

- Updated dependencies [920f89c]
  - @texivora/backend@0.47.0

## 0.60.3

### Patch Changes

- 6385c40: The page of a plugin uses the full width beside the list, the Plugins screen no longer has a header with only its name, and a link to a plugin that does not exist answers with a 404.

  A plugin that is about to install keeps its progress when it is opened or the window is returned to.

## 0.60.2

### Patch Changes

- 83b0088: Start in development with plugins that are on different versions of the plugin SDK.

## 0.60.1

### Patch Changes

- 25cc089: Route people's own domains to the sites Worker, and set the address they point at.

## 0.60.0

### Minor Changes

- 11b13b7: Add your own domains to a site from the Publish dialog, with the DNS records to copy and how far each domain is.

### Patch Changes

- Updated dependencies [11b13b7]
  - @texivora/backend@0.46.0
  - @texivora/kernel@0.46.0
  - @texivora/ui@0.10.0
  - @texivora/page-renderer@0.17.3
  - @texivora/queries@0.9.10
  - @texivora/theme-import@0.2.8

## 0.59.0

### Minor Changes

- 3b6ce28: Connect proven domains through Cloudflare, keep checking that they are still proven, and serve sites on them. Studio does not offer it yet.

### Patch Changes

- Updated dependencies [3b6ce28]
  - @texivora/backend@0.45.0

## 0.58.1

### Patch Changes

- Updated dependencies [2ac68fd]
  - @texivora/backend@0.44.0
  - @texivora/kernel@0.45.0
  - @texivora/page-renderer@0.17.2
  - @texivora/queries@0.9.9
  - @texivora/theme-import@0.2.7

## 0.58.0

### Minor Changes

- 9b61cda: Show what each plugin says about itself, with its category, instead of a page made for icon packs.

### Patch Changes

- Updated dependencies [9b61cda]
  - @texivora/backend@0.43.0

## 0.57.0

### Minor Changes

- d47c970: Open a plugin to see it in full beside the list, and search, filter and sort plugins. Installing goes on in the background with its progress on the plugin, and in the notifications once you leave the Plugins screen.

### Patch Changes

- Updated dependencies [d47c970]
  - @texivora/backend@0.42.0
  - @texivora/ui@0.9.0

## 0.56.3

### Patch Changes

- Updated dependencies [11cdd20]
  - @texivora/backend@0.41.3

## 0.56.2

### Patch Changes

- ef8e78d: Log what kind of internal error a request failed with, such as `DatabaseError` or `SQLITE_BUSY`, and never its message or other private details.
- Updated dependencies [ef8e78d]
  - @texivora/backend@0.41.2

## 0.56.1

### Patch Changes

- 89450d3: Count the theme tokens that only an element's states use. Deleting such a token is now refused with the pages that use it, and **Detach missing tokens** also clears them from states and size classes.
- Updated dependencies [89450d3]
  - @texivora/backend@0.41.1
  - @texivora/kernel@0.44.1
  - @texivora/page-renderer@0.17.1
  - @texivora/queries@0.9.8
  - @texivora/theme-import@0.2.6

## 0.56.0

### Minor Changes

- 23210f7: Design how an element changes on hover. Choose **Hover** beside **Appearance** in the inspector and change its fill, text color, opacity or border. The canvas shows the hover design while you edit it, and Preview and published pages show it under the pointer or when the keyboard reaches the element. A text color can also be inherited from the element around it, always or only on hover.

### Patch Changes

- Updated dependencies [23210f7]
  - @texivora/backend@0.41.0
  - @texivora/kernel@0.44.0
  - @texivora/page-renderer@0.17.0
  - @texivora/queries@0.9.7
  - @texivora/theme-import@0.2.5

## 0.55.0

### Minor Changes

- 4c83c75: Link words inside a text. Select them while editing the text on the canvas and choose **Link** to open a web address, a page, a section, an email address or a telephone number. Clicking a link in a selected text changes or removes it.

### Patch Changes

- Updated dependencies [4c83c75]
  - @texivora/backend@0.40.0
  - @texivora/kernel@0.43.0
  - @texivora/page-renderer@0.16.0
  - @texivora/queries@0.9.6
  - @texivora/theme-import@0.2.4

## 0.54.1

### Patch Changes

- 1e70cd1: Removing an icon pack is refused while pages or components show its icons, and Studio says which ones do.
- Updated dependencies [1e70cd1]
  - @texivora/backend@0.39.0
  - @texivora/kernel@0.42.0
  - @texivora/page-renderer@0.15.1
  - @texivora/queries@0.9.5
  - @texivora/theme-import@0.2.3

## 0.54.0

### Minor Changes

- a2424b3: Place icons on pages. The canvas tools have an **Icon** button that searches the packs the project has installed. An icon has its own size, color or theme color, link and label, and is published as part of the page, without a font or script. The site carries the licenses of the packs it uses.

### Patch Changes

- Updated dependencies [a2424b3]
  - @texivora/backend@0.38.0
  - @texivora/kernel@0.41.0
  - @texivora/page-renderer@0.15.0
  - @texivora/queries@0.9.4
  - @texivora/theme-import@0.2.2

## 0.53.0

### Minor Changes

- ca59b6c: Install icon packs in a project from its new **Plugins** screen: Lucide for interface icons and Simple Icons for logos. Placing icons on pages comes next.

### Patch Changes

- Updated dependencies [ca59b6c]
  - @texivora/backend@0.37.0

## 0.52.1

### Patch Changes

- 38ae214: The browser icon of a local copy has a **LOCAL** ribbon, so its tabs stand out from production.
- Updated dependencies [38ae214]
  - @texivora/ui@0.8.7

## 0.52.0

### Minor Changes

- a32c996: **Import** in the theme editor opens one dialog with two steps: drop a file or enter a website address, then choose what replaces each part of your theme. Colors, spacing, radii and text styles are reordered by dragging them, with the arrow keys on their handle or from its menu, instead of with arrow buttons.

  In a dialog with dropdowns or switches, only the content scrolls, so its title and buttons stay in view.

### Patch Changes

- Updated dependencies [a32c996]
  - @texivora/theme-import@0.2.1
  - @texivora/ui@0.8.6
  - @texivora/backend@0.36.1

## 0.51.0

### Minor Changes

- f66d1ff: Import a theme from a website: enter its address, and Studio reads the colors, type and corners the page is drawn with. Choose what replaces each part of your theme before it reaches the draft. Text, images and font files are not copied.

### Patch Changes

- Updated dependencies [f66d1ff]
  - @texivora/backend@0.36.0
  - @texivora/kernel@0.40.0
  - @texivora/theme-import@0.2.0
  - @texivora/page-renderer@0.14.2
  - @texivora/queries@0.9.3

## 0.50.0

### Minor Changes

- cdcdb2d: Import a theme from a file: one exported from another project, design tokens in the W3C format, or a CSS file with custom properties, such as a shadcn or Tailwind theme. Choose what replaces each part of your theme before it reaches the draft. **Export** downloads the theme as a file.

### Patch Changes

- Updated dependencies [cdcdb2d]
  - @texivora/kernel@0.39.0
  - @texivora/theme-import@0.1.0
  - @texivora/backend@0.35.1
  - @texivora/page-renderer@0.14.1
  - @texivora/queries@0.9.2

## 0.49.0

### Minor Changes

- f905e81: Headers and side columns can stay in view while the page scrolls. Turn on **Stay in view** under Position and set how far from the top it stays. On phones, a side column flows with the page again on its own.

### Patch Changes

- Updated dependencies [f905e81]
  - @texivora/backend@0.35.0
  - @texivora/kernel@0.38.0
  - @texivora/page-renderer@0.14.0
  - @texivora/queries@0.9.1
  - @texivora/theme-import@0.0.7

## 0.48.0

### Minor Changes

- 11f5264: Before you erase a removed field's values, Studio lists the releases that use the field, with the live one marked, since they will show it as empty.

### Patch Changes

- Updated dependencies [11f5264]
  - @texivora/backend@0.34.0
  - @texivora/kernel@0.37.0
  - @texivora/queries@0.9.0
  - @texivora/page-renderer@0.13.1
  - @texivora/theme-import@0.0.6

## 0.47.0

### Minor Changes

- 9c33bef: Published pages follow their address and the time. A page whose query reads a search parameter, as in `/events?type=music`, shows what a visitor's address asks for, and a list such as "from today on" stays right as days pass without publishing again.

### Patch Changes

- Updated dependencies [9c33bef]
  - @texivora/backend@0.33.0
  - @texivora/kernel@0.36.0
  - @texivora/page-renderer@0.13.0
  - @texivora/queries@0.8.0
  - @texivora/theme-import@0.0.5

## 0.46.0

### Minor Changes

- 6405246: Every web app has a Not found and an Error page, listed under its pages. Sites show them for unknown addresses and for pages that fail to load, with a default design until you edit it.

### Patch Changes

- Updated dependencies [6405246]
  - @texivora/backend@0.32.0
  - @texivora/kernel@0.35.0
  - @texivora/page-renderer@0.12.0
  - @texivora/queries@0.7.4
  - @texivora/theme-import@0.0.4

## 0.45.0

### Minor Changes

- eb60a33: Choose how repeated copies are laid out: how many go in each row or column, how many rows or columns show, whether they wrap, how many are in view when they do not, and whether what does not fit shows, hides or scrolls. Published pages are now as tall as the window and scroll only when their content needs it, whatever height their canvas frame has.

### Patch Changes

- Updated dependencies [eb60a33]
  - @texivora/kernel@0.34.0
  - @texivora/page-renderer@0.11.0
  - @texivora/backend@0.31.1
  - @texivora/queries@0.7.3
  - @texivora/theme-import@0.0.3

## 0.44.0

### Minor Changes

- 2f0b1e4: Drag across a number field in the inspector to change its value. Hold Shift to move ten steps at a time.

## 0.43.0

### Minor Changes

- da664fd: Let a collection's date fields fill themselves in when an item is created or first published. Published on does this in new Posts collections.

### Patch Changes

- Updated dependencies [da664fd]
  - @texivora/backend@0.31.0
  - @texivora/kernel@0.33.0
  - @texivora/page-renderer@0.10.2
  - @texivora/queries@0.7.2
  - @texivora/theme-import@0.0.2

## 0.42.2

### Patch Changes

- bbda2d8: Show when an item was created or updated in the date format you choose, on the canvas and on published pages. Pick an item's dates and date filters from the same calendar the table uses, with menus for the month and year.
- Updated dependencies [bbda2d8]
  - @texivora/kernel@0.32.1
  - @texivora/page-renderer@0.10.1
  - @texivora/ui@0.8.5
  - @texivora/backend@0.30.1
  - @texivora/queries@0.7.1
  - @texivora/theme-import@0.0.1

## 0.42.1

### Patch Changes

- 11902ca: Stop the console error that appeared when a collection finished filling with sample items, or when you left it while it was filling.

## 0.42.0

### Minor Changes

- 7378114: A page can be published once for each item of a collection, at its own address, and a list's items link to their pages. Menus open above the Feedback button.

### Patch Changes

- Updated dependencies [7378114]
  - @texivora/backend@0.30.0
  - @texivora/kernel@0.32.0
  - @texivora/page-renderer@0.10.0
  - @texivora/queries@0.7.0
  - @texivora/ui@0.8.4

## 0.41.0

### Minor Changes

- 7772493: Preview shows a page as its published site does, filling the window at its real size and showing up to 100 rows of a list. Select lists open above the Feedback button. A component prop mapped to an image field now shows the image, in that copy only. Undo and redo follow the order edits were made, on the page and in components edited through a copy. A reload keeps those component edits, and any page draft beside them. Publishing waits for list settings that are still saving. A grid can become a row on tablets and phones. The Data screen starts with development data.

### Patch Changes

- Updated dependencies [7772493]
  - @texivora/kernel@0.31.1
  - @texivora/page-renderer@0.9.1
  - @texivora/ui@0.8.3
  - @texivora/backend@0.29.4
  - @texivora/queries@0.6.2

## 0.40.1

### Patch Changes

- 543a67e: Removing two collection filters in quick succession no longer brings the first one back.

## 0.40.0

### Minor Changes

- 4360c8c: Create component placeholders by name and choose where their values render. Connect a component copy to a collection or variable, edit its query and map the result fields from the canvas action bar. Edit shared props and copy values from the canvas action bar. Drag a prop from its list onto a component to place it at the pointer, between the words of a text or onto an image, and edit or delete it from its row. Props in text are badges: click one to change how it shows, give it a sample, or switch between its name and the sample. Type `{Name}` or use Insert value to add one to a sentence. A placed prop is an element like any other: move, resize, style or delete it on the page, and double-click a component to reach the elements inside it. Drag variables onto elements, hide extra repeated rows while designing, and make bounded containers scroll their contents. The canvas action bar's panels open as tabs in one place, level with the top of the bar.

### Patch Changes

- Updated dependencies [4360c8c]
  - @texivora/kernel@0.31.0
  - @texivora/page-renderer@0.9.0
  - @texivora/backend@0.29.3
  - @texivora/queries@0.6.1

## 0.39.0

### Minor Changes

- b83731a: Configure a collection list in Studio with field chips, sorting, filters, a row limit and stack, row or grid layout. Drag a collection from the project sidebar to place its list on the canvas.

### Patch Changes

- Updated dependencies [b83731a]
  - @texivora/kernel@0.30.0
  - @texivora/queries@0.6.0
  - @texivora/page-renderer@0.8.0
  - @texivora/backend@0.29.2

## 0.38.0

### Minor Changes

- d34e9da: A collection can be shown on a page from the canvas toolbar's Collection button. It adds a list with one item per entry, showing its title, without writing a query or making a component.

### Patch Changes

- Updated dependencies [d34e9da]
  - @texivora/kernel@0.29.0
  - @texivora/backend@0.29.1
  - @texivora/page-renderer@0.7.1
  - @texivora/queries@0.5.1

## 0.37.0

### Minor Changes

- 773370d: Published pages show real content. Variables, links and components filled from a list are rendered from a collection's published live items, and the live site follows when an item is published, changed, taken back or deleted, without publishing the site again. Development samples and drafts never reach a published page, and publishing names any page whose data is gone. Images that only withdrawn items showed leave the site with them, a release cannot go live again without the collections it shows, and the publish dialog says when a variable was changed since the site was published.

### Patch Changes

- Updated dependencies [773370d]
  - @texivora/backend@0.29.0
  - @texivora/kernel@0.28.0
  - @texivora/page-renderer@0.7.0
  - @texivora/queries@0.5.0

## 0.36.1

### Patch Changes

- a3c2a8b: Links in a release preview no longer ignore a click made while the page is still loading.

## 0.36.0

### Minor Changes

- 590f48a: Fill a component from a variable. **Fill from** in a copy's action bar picks a variable and matches the component's props to its columns by name. A list shows one copy per item, stacked down or across with a gap you choose, or only its first item. Each copy takes its text, image, link and visibility from its own item. This replaces containers that repeated their contents for a list: pages that used one show the contents once and say so when opened.

### Patch Changes

- Updated dependencies [590f48a]
  - @texivora/kernel@0.27.0
  - @texivora/backend@0.28.2
  - @texivora/page-renderer@0.6.7
  - @texivora/queries@0.4.6

## 0.35.4

### Patch Changes

- 35cbc47: Double-clicking a linked value on the canvas now always starts editing its text. Its settings used to open over it and take the second click.

## 0.35.3

### Patch Changes

- be2a8ed: Preserve open resources and the current tab when restoring a settings overlay, regardless of whether restoration happens before or after the settings redirect.

## 0.35.2

### Patch Changes

- 14ecf54: Fit project header controls to the space beside the explorer, keep component prop panels aligned as the canvas moves, and preload notifications during Studio navigation to avoid a duplicate hydration request. Keep long state labels from squeezing the editable page name and keep notification preload failures local to the notification query.

## 0.35.1

### Patch Changes

- a540ff9: Use a shared generation request budget across jobs and direct sample requests. Reserve rolling-minute and actual remaining daily quota atomically, honor shared provider reset feedback, and checkpoint quota waits without failing pending items. Stream individual completions and preserve replay safety with migrations 0031 and 0032. Remove the per-job concurrency ceiling and widen the project explorer.

  Add durable pause, resume, stop and notification dismissal with migration 0033. Show a compact notification list with accessible colored status icons, standard workspace/project icons, scope filters and generic capacity-wait messaging.

  Bound database work per generation step, reconcile terminal background failures, retain unfinished notifications beyond the history limit, and avoid charging quota for unsupported collection schemas. Refresh development query previews as samples arrive. Preserve explorer searches in the URL and show collection creation only to project designers.
- Updated dependencies [a540ff9]
  - @texivora/backend@0.28.1
  - @texivora/kernel@0.26.2
  - @texivora/page-renderer@0.6.6
  - @texivora/queries@0.4.5

## 0.35.0

### Minor Changes

- 7d6efe9: Persist AI sample jobs and notification progress on the server, execute batches with Cloudflare Workflows and retry pending dispatches from a scheduled outbox. Close the dialog immediately, show a toast and expose durable progress from the global notification bell. Refresh the active development collection as rows arrive; accepted jobs survive navigation, reloads and closing Studio. Add migration 0030 and Workflow bindings for Studio environments.

  Organize project navigation as independently collapsible app, Backend and Resources explorer groups, with search, Pages, Components, collections and a pinned Add to project action. Preserve collapse choices per project.

### Patch Changes

- Updated dependencies [7d6efe9]
  - @texivora/backend@0.28.0
  - @texivora/ui@0.8.2

## 0.34.0

### Minor Changes

- f281a99: Organize page tools beneath their page and collection data beneath Backend, and open saved component designs from the sidebar. Preserve component copies when dragging or rotating them. Keep element controls inside the canvas. Create props from a list, choose their render targets, edit defaults and preview temporary test values in connected panels. Generate development collection samples with AI, with basic samples available as an alternative. Add the AI panel to Studio's development tools.

### Patch Changes

- Updated dependencies [f281a99]
  - @texivora/kernel@0.26.1
  - @texivora/backend@0.27.0
  - @texivora/page-renderer@0.6.5
  - @texivora/queries@0.4.4

## 0.33.0

### Minor Changes

- b8f6b5d: Autosave. Pages and components save on their own as you edit them, so the Save button is gone and the project bar shows whether everything is saved. Autosaved changes go live only when you publish, even with auto publish on, which waits while autosaved changes are unpublished. Turn autosave off in Appearance settings to save by hand.

### Patch Changes

- Updated dependencies [b8f6b5d]
  - @texivora/kernel@0.26.0
  - @texivora/backend@0.26.0
  - @texivora/page-renderer@0.6.4
  - @texivora/queries@0.4.3

## 0.32.0

### Minor Changes

- 5a362f7: Components. Make a component from any element in its action bar, and a copy takes its place. Edit its main design in the page editor, turn its texts, images, links and visibility into props, choose the apps that can use it, and place copies from the toolbar, each with its own prop values. Editing the main design changes every copy. Page documents move to version 13 for copies and prop bindings, and published sites draw each copy as its component's design.

### Patch Changes

- Updated dependencies [5a362f7]
  - @texivora/kernel@0.25.0
  - @texivora/backend@0.25.0
  - @texivora/page-renderer@0.6.3
  - @texivora/queries@0.4.2

## 0.31.0

### Minor Changes

- 4640292: States are automatic. The selected element's action bar lists the built-in states that fit its data and its custom states; choosing one shows it on the canvas, and the first edit in it gives it a design. Loading shows a skeleton or a loading indicator with a choice of icon, set per element and followed by its contents. Page documents move to version 12 for the loader choice, and the inspector's States section is removed.

### Patch Changes

- Updated dependencies [4640292]
  - @texivora/kernel@0.24.0
  - @texivora/backend@0.24.1
  - @texivora/page-renderer@0.6.2
  - @texivora/queries@0.4.1

## 0.30.0

### Minor Changes

- 618c331: Choose Live or Development data from a menu at the start of the project bar. Each option shows when that data was last published and last edited, read by the new `collections.activity` operation. Items now record when they were published (`published_at`, migration `0026`).

### Patch Changes

- Updated dependencies [618c331]
  - @texivora/backend@0.24.0

## 0.29.0

### Minor Changes

- 1418999: Link values from a small action bar to the right of the selected element: **Insert value** puts a variable's column into a text at the caret, and images link their picture and description there. Linked values show as chips in the text; click one to change it, format it with choices that fit its type, or remove it. The inspector's Data links section is removed.

## 0.28.0

### Minor Changes

- 7d893ec: Name variables in plain words such as "All posts"; templates and conditions use the key derived from the name (`all_posts`). **Edit query** opens the variable's query in a dock below the canvas, sharing the space with the inspector as tabs on narrow screens. Dragging a variable onto the canvas is removed.

### Patch Changes

- Updated dependencies [7d893ec]
  - @texivora/kernel@0.23.0
  - @texivora/queries@0.4.0
  - @texivora/backend@0.23.1
  - @texivora/page-renderer@0.6.1

## 0.27.0

### Minor Changes

- 0d112d5: Give any element Loading, Error, Not found, Empty and custom states. Add them from the inspector's **States** section, design each from the state switcher in the editor bar, and limit an element to some states with **Show in**. The canvas follows development data in Automatic, drawing a skeleton while data loads and a dimmed row for an empty list. Published pages show each element's Ready design until they resolve states from data.

### Patch Changes

- Updated dependencies [0d112d5]
  - @texivora/backend@0.23.0
  - @texivora/kernel@0.22.0
  - @texivora/queries@0.3.0
  - @texivora/page-renderer@0.6.0

## 0.26.0

### Minor Changes

- 385cb7f: Filter a collection's items on the server from a **Filter** panel or a column heading's menu, with each filter kept in the URL and shown as a removable chip. A column heading's right-click menu also sorts, moves and hides the column. **Clear query** empties the docked query, and an empty query no longer shows the last query's rows.

### Patch Changes

- Updated dependencies [385cb7f]
  - @texivora/backend@0.22.0
  - @texivora/kernel@0.21.0
  - @texivora/page-renderer@0.5.9
  - @texivora/queries@0.2.2

## 0.25.0

### Minor Changes

- 24a4162: Reset a forgotten password from the sign-in page. Studio emails a link that works once, for an hour, and signs the account out everywhere when it is used. The answer and its timing are the same whether or not an address has an account. In development, Studio and Website run through portless at `https://studio.texivora.localhost` and `https://texivora.localhost`, so a password manager can keep one saved address.

### Patch Changes

- Updated dependencies [24a4162]
  - @texivora/backend@0.21.0

## 0.24.4

### Patch Changes

- 40ba0ab: Move Query into a shadcn sidebar footer with open and close indicators, keep dock height in local state, and expand selected graph nodes into animated inline editors. Center table empty and error states in the available content area.

  Keep dock actions in the query header and node actions together, align the sidebar and table footers, and place Result below suggested steps. Use a single Data environment switch and add Ctrl/Cmd+J to toggle the query panel, including from the SQL editor. Animate panel layouts and graph bounds toward stable targets with reduced-motion support.

  Choose 1–100 sample items in a dialog. A labeled Live/Development switch controls collection browsing and read-only Data query previews together; page canvases continue using development data. Preview caches retain successful rows only within the same project, backend and environment. Existing query-preview callers default to development data, with unchanged authorization and project isolation. No migration is required.

  Show sample-generation failures inside the dialog while preserving the entered count for retry. Bind the requested slugs as one JSON value so larger batches, including 35 and 100 items, stay within the database parameter limit while retaining atomic authorization, capacity, field-revision and address checks.

  Start visual queries with a single collection node. Contextual plus controls open circular icon choosers to their right with hover/focus tooltips, clockwise reveals and reverse closing. Query nodes poof in and out using the existing Motion dependency. Automatic overview fitting stays at or below 100% while manual zoom remains available, and join node identities remain stable when earlier joins are removed. These graph interactions add no document or database migration.
- Updated dependencies [40ba0ab]
  - @texivora/backend@0.20.1
  - @texivora/kernel@0.20.1
  - @texivora/ui@0.8.1
  - @texivora/page-renderer@0.5.8
  - @texivora/queries@0.2.1

## 0.24.3

### Patch Changes

- b8857ea: Keep saved queries repairable after schema changes, reset visual and applied state on discard, and retain successful canvas data through query errors. Preserve edits made during saves, reject stale variable drafts, disambiguate joined text columns, refresh query previews after data writes, and limit nested list expansion.

## 0.24.2

### Patch Changes

- 2f886ac: Ask before the first live-item mutation in a project’s browser-tab session, including table edits, item forms, publishing, unpublishing and bulk deletion. Cancelling sends no write, development edits need no acknowledgement, and account cleanup clears the confirmation.

## 0.24.1

### Patch Changes

- c7652da: Open queries in a resizable bottom dock that reduces the data area above it, with side-by-side editor/results and content-area maximize/restore. Keep step controls in the graph, remove React Flow attribution and remove the redundant Data heading from the shared layout.

## 0.24.0

### Minor Changes

- 24e4478: Create scoped project variables from checked queries, fixed values or address parameters. Link text and images with display formats, repeat list templates, and design against development data while editing a variable’s query beside the page.

  Page document version 10 adds stable variable references. Older pages convert on read without rewriting history; rollback must retain the version 10 reader. Migration 0025 adds project variable documents and immutable revisions. Published live-data resolution follows in the published-data slice; existing static output keeps the element’s placeholder values.

### Patch Changes

- Updated dependencies [24e4478]
  - @texivora/kernel@0.20.0
  - @texivora/queries@0.2.0
  - @texivora/backend@0.20.0
  - @texivora/page-renderer@0.5.7

## 0.23.0

### Minor Changes

- 33b83fb: Query a project's collections on the Data screen. **Query** opens an editor with two tabs over one query: Visual builds it as a flow chart of steps (a collection, joins along reference fields, filters, a group, a sort, columns and a limit), offering only the steps and choices that fit and marking steps that no longer do, and SQL writes it as one `SELECT`, completed and checked as it is typed. Results come from development data and follow edits after a pause, or wait for **Apply** when Apply live edits is off; through a mistake the last rows that ran stay. Selecting a step shows the rows at that point, and each step shows how many rows reach it. The new `queries.preview` operation needs the `design` permission, reads only development data, and returns at most 1,000 rows.

### Patch Changes

- Updated dependencies [33b83fb]
  - @texivora/backend@0.19.0
  - @texivora/queries@0.1.0

## 0.22.0

### Minor Changes

- 7492660: Collections get a Reference field type, which points at an item of another collection of the project, or of the same one. The item form searches that collection for the item, and the table shows its title. A reference must point at an item in the same data, live or development, and a collection cannot be deleted while another collection's fields point at it. Copying live data into development data now keeps each item's ID, so references hold in the copies.

### Patch Changes

- Updated dependencies [7492660]
  - @texivora/backend@0.18.0
  - @texivora/kernel@0.19.0
  - @texivora/page-renderer@0.5.6
  - @texivora/queries@0.0.6

## 0.21.0

### Minor Changes

- 2e95f18: Removing a field from a collection now retires it instead of losing its values: items keep them, and saving an item no longer drops them. The collection dialog lists removed fields, restores one with its values, or erases its values for good from every item. Changing a field's type, or removing a choice's options, converts each item's value, such as the text `12` to the number 12, and empties values that cannot be converted. Before such a change, or one that makes a field required, the dialog shows how many live values it would empty and how many items it would leave without a required value. The backend adds `collection.preview` and `collection.erase_field`.

### Patch Changes

- Updated dependencies [2e95f18]
  - @texivora/backend@0.17.0
  - @texivora/kernel@0.18.0
  - @texivora/page-renderer@0.5.5
  - @texivora/queries@0.0.5

## 0.20.0

### Minor Changes

- a724756: Keep development data apart from live data. Every collection item now belongs to development data, which owners and designers design with, or live data, the real content published sites show; existing items are live. A new collection starts its development data with three sample items made from its fields. The Data screen's new Live and Development switch shows one or the other to owners and designers, while editors and viewers see live data only. In development, **Fill** adds more samples or replaces the development data with copies of the live items' drafts, and nothing is published. The new `collection_items.sample` and `collection_items.copy` operations need the `design` permission, as reading or writing development data does; publishing takes live items only.

### Patch Changes

- Updated dependencies [a724756]
  - @texivora/backend@0.16.0
  - @texivora/kernel@0.17.0
  - @texivora/page-renderer@0.5.4
  - @texivora/queries@0.0.4

## 0.19.0

### Minor Changes

- 0105edf: Manage a project's collections in Studio. The new Data screen lists the Backend's collections and shows a collection's items in a table that the server searches, sorts and pages, with the search, sort and page in the URL. Select and delete items together, drag and hide columns, edit text, numbers and dates in place, and open an item in a form docked beside the table. Each collection has its own address under Data. Start a collection from a preset, rename, open or delete it from its context menu, and edit its fields. Collections now need at least one field. Editors choose the pages an item links to through the new `pages.targets` operation, which lists only page names and apps. The UI package adds Checkbox, Calendar, Table and PopoverAnchor.

### Patch Changes

- Updated dependencies [0105edf]
  - @texivora/ui@0.8.0
  - @texivora/backend@0.15.1
  - @texivora/kernel@0.16.1
  - @texivora/page-renderer@0.5.3
  - @texivora/queries@0.0.3

## 0.18.1

### Patch Changes

- Updated dependencies [d3307c3]
  - @texivora/backend@0.15.0
  - @texivora/kernel@0.16.0
  - @texivora/page-renderer@0.5.2
  - @texivora/queries@0.0.2

## 0.18.0

### Minor Changes

- 74095d1: Share a project as a Designer, Editor or Viewer. Designers edit pages, the theme and assets and publish; Viewers see the project, as people you shared with did before. You choose a role when you invite someone and can change it later in sharing; inviting someone who already has access asks you to change their role instead. Only the owner can move a site to a new address or restore an archived app.

### Patch Changes

- Updated dependencies [74095d1]
  - @texivora/backend@0.14.0
  - @texivora/kernel@0.15.0
  - @texivora/page-renderer@0.5.1
  - @texivora/queries@0.0.1

## 0.17.1

### Patch Changes

- 496fa28: Owners can publish sites from Studio in production, to `<address>.texivora.app`.

## 0.17.0

### Minor Changes

- e387e51: Theme spacing tokens and text styles shrink on tablets and phones with the rest of an adapting page, in Studio and on published sites.
- 35a9fbc: A new app can start as a copy of an existing app, keeping how every page looks on each screen size.
- e643640: Pages can show images from the project's library. Place them with the new Image tool, drop image files on the canvas, or drag them from the library onto a page. Published sites carry their own copies.
- dc30696: Phone-first pages keep their content in a centered column on tablets and desktops, and any page can set a Content width for its content.
- f376552: Each project has an image library: owners upload PNG, JPEG, WebP and GIF images up to 10 MB from the new Assets page, and everyone who can open the project sees them.

### Patch Changes

- e864409: The asset library shows images while they upload, previews an image when you click it, has a right-click menu to preview, download or delete, and asks to confirm a delete on the card instead of in a dialog. Images used on pages show a link badge that lists those pages on hover, and the preview lists them too. The preview has its own address (`?preview=` and the image's ID), says so when that image is not in the library, opens as a drawer on small screens, steps between images with the arrow keys or its buttons, and offers Download and Delete. Uploads and deletes only show a toast when they fail. The Assets page opens in a tab of its own, named Assets.
- 97eb3c9: The application icon picker reads the open application from the settings instead of a prop.
- 1bc3297: Studio has an **Open links in** setting: Current tab or New tab. You choose a default in Appearance, and a workspace or project can choose its own for everyone. Ctrl, Cmd and middle clicks always open a new tab.
- a5d7a59: Studio's route files are laid out in nested folders. Every address stays the same.
- 7b088f5: Opening something in a new tab now selects the tab that already shows it instead of opening a second one, and following a link to something another tab shows switches to that tab.
- 0c37a62: The page editor chooses between its editor, loading, error and unavailable states with early returns.
- af0dcf2: The project asset library keeps its toolbar while it loads or fails to load, and Retry loads it again.
- a65a8a9: The releases screen keeps its toolbar while it loads or fails to load, and a releases pane in split view shows its own loading and error states instead of blanking the screen.
- b345f09: Studio's components read the open project and its view settings from the address themselves instead of having them passed in. Nothing changes for people using Studio.
- 28ecc18: The settings overlay loads the workspace or project it shows through the router, so a section never renders without its data and an unavailable one shows a single message.
- 19b9c6e: Image alt text keeps the spaces you type, image resize handles stay reachable, new images fit inside a padded container, and release previews show the release's own image copies. Asset usages link only to editors you can open, and focus returns to the asset after a preview closes. A command picker action and a reload select the tab that already shows the resource, Search Studio follows the **Open links in** setting, and shared projects follow their workspace's choice.
- 8340dc5: The projects list shows its New project button while it loads, and the projects and workspaces lists render through React Layout states.
- 6cb2805: The project theme keeps its toolbar while it loads or fails to load, and Retry loads it again.
- Updated dependencies [e387e51]
- Updated dependencies [e864409]
- Updated dependencies [35a9fbc]
- Updated dependencies [1bc3297]
- Updated dependencies [e643640]
- Updated dependencies [dc30696]
- Updated dependencies [f376552]
- Updated dependencies [19b9c6e]
  - @texivora/kernel@0.14.0
  - @texivora/page-renderer@0.5.0
  - @texivora/backend@0.13.0

## 0.16.1

### Patch Changes

- 5c545ce: Studio finds a project's open parts, apps and Web apps with typed-natural-query instead of hand-written part predicates.

## 0.16.0

### Minor Changes

- 8cfbe64: Pages adapt to tablets and phones on their own. Rows wrap on tablets and become columns on phones with the same alignment, elements wider than the screen fit it, and large text and spacing shrink. Changes made on Tablet or Phone still win, inspector sections mark what was adapted with an option to keep the desktop values, and a page can turn **Adapt automatically** off. Page documents are version 7 and the renderer is version 9.
- 7210eca: Edit a page's Tablet and Phone layouts. With another size class selected, changes to sizes, positions, layout and appearance apply to that class only, inspector sections mark what the class changes with a reset, elements can be hidden in one class, and deleting asks whether to hide the element there instead.
- 0a971c8: Elements placed in the center of a free page or container are pinned to the center, so they stay centered on wider and narrower screens and on the published site. Elements near the right edge are pinned to the right, and elements spanning the width to both sides.

### Patch Changes

- Updated dependencies [8cfbe64]
  - @texivora/kernel@0.13.0
  - @texivora/page-renderer@0.4.0
  - @texivora/backend@0.12.2

## 0.15.0

### Minor Changes

- ff1b189: Studio previews pages in each size class. A switcher in the project header shows an app's pages as Desktop, Tablet or Phone, with the class the app is designed in marked. Canvases draw each class's overrides at its width, and other classes are read only until editing overrides arrives.

### Patch Changes

- Updated dependencies [7a13951]
- Updated dependencies [6af226d]
  - @texivora/kernel@0.12.0
  - @texivora/page-renderer@0.3.0
  - @texivora/backend@0.12.1

## 0.14.0

### Minor Changes

- 5500653: Studio has a theme editor. Open Theme from the project sidebar, as a tab or beside a page in split view, to add, rename, reorder and delete colors, spacing, radii and text styles, choose the colors the published site uses, or randomize the starter tokens, with a live light and dark preview. Unsaved theme changes survive reloads until they are saved or discarded, and every canvas in the project draws with them. A header button shows canvases in light or dark colors.
- 9e44d8c: The inspector binds fields to theme tokens. Fill, text color, border color, corner radius, gap and padding have a token button; a bound field shows the token's name, follows changes to the theme, and can be detached back to a value. Text elements take a text style, which detaches when one of its fields is edited. Elements that use a token the theme no longer has show a warning with a way to detach them.

### Patch Changes

- e81ef0c: Projects now store their theme. Migration `0017` gives every project the starter theme and keeps each saved theme as a revision. Owners save the theme against the revision they loaded; a save cannot delete a token a saved page still uses. Publishing renders the site with the saved theme, refuses pages that use a token the theme no longer has, and records the theme revision in the release, so the publish dialog shows a newer saved theme as a change. Saving the theme republishes sites that publish automatically.
- 635a565: Pages can now refer to project theme tokens. The kernel defines the project theme (colors with light and dark values, spacing, radii and text styles), the starter theme every project will start with, and a randomizer that rerolls the starter tokens into a new palette, roundness and font pairing while keeping text readable. Page documents move to version 5, which adds token references and letter spacing; version 4 pages read unchanged. The page renderer publishes theme colors as CSS custom properties in `_site/theme.css`, with light, dark or the visitor's color scheme, and resolves the other tokens when rendering. Releases record document version 5.
- Updated dependencies [5500653]
- Updated dependencies [e81ef0c]
- Updated dependencies [635a565]
  - @texivora/kernel@0.11.0
  - @texivora/page-renderer@0.2.0
  - @texivora/backend@0.12.0

## 0.13.0

### Minor Changes

- c87bbbe: Dragging an element onto a stack on the canvas now places it in the stack's flow, at the line that shows where it goes, instead of turning the stack into a free container. Dragging within a stack reorders it, and elements moved into a free container keep their place on the page. The Layout section sets a stack's alignment from a grid, spaces its children out or stretches them, wraps horizontal stacks and sets padding per side. Hovering a selected stack shades its padding and the gaps between its children. Absolute position takes a stack's child out of its flow, so it can be pinned, such as a badge in a card's corner. Switching a free container to a stack lines its children up in the order they sit on the page, and elements drawn in a stack go where they are drawn and fit across it. The arrow keys along a stack move the selected element one place. Fill is offered only inside stacks and Hug only for elements with content, and resizing one side of an element no longer turns the other side's Fill or Hug into a fixed size.
- 340ec3b: Split view now belongs to the project instead of one app's pages. Put a Web app page beside a Mobile app page, or a page beside its releases, with **Open in split view** in the menus of pages, apps, Releases and releases. Choose halves or a two-thirds layout from the pane header, and drag the divider to resize the panes. One click on a pane makes it the one you edit. Links to the old split view still open it.
- 0436203: New pages, including the starter Home page of a new project, now stack their content vertically and stretch it across the page, so elements line up without being placed by hand. Choose Free position in the page's Layout section to place elements anywhere. Existing pages keep their layout.
- 2a6e4bd: Studio tabs now show one resource each, such as a page, Releases or a release, so several tabs can be open on one project. Ctrl-click, Cmd-click or middle-click on a link, or **Open in new tab** in the menu of a page, app, Releases or release row, opens it in a new tab, and the new tab button opens what the command menu finds in one. A new project opens in its own tab. Each tab shows an icon of what it is, such as the app's icon for a page of a Web or Mobile app, and its name, adding the project only when two open tabs share a name. Resting on a tab for 1.5 seconds previews what it shows. Tabs come back after a reload, and the command menu and Studio home list recent resources. A project's unsaved drafts are kept until its last tab closes.
- e471f96: When a newer Studio is deployed, a download icon appears in the side rail instead of a toast that never closes. Hovering or focusing it shows the new version and what changed since the running one, and clicking it refreshes, asking first when pages have unsaved changes. `/api/version` lists those changes when given the running version as `since`. **Back to website** moves from the foot of the side rail into the account menu. `@texivora/ui` adds a `HoverCard` component.

### Patch Changes

- 9992030: The **New page** dialog now names the app the page joins and has a labelled name field with **Cancel** and **Create page** buttons. Cancelling clears what you typed. The project header has a **New page** button, with a tooltip naming the app.
- 4a3b38f: The project sidebar no longer repeats the project's parts as a summary line, such as "Web app + Mobile app + Backend", above the parts list.
- 04f1b3d: Split view fixes: the editor and Releases now lay out by the width of their pane, so a narrow pane stacks the inspector or release list instead of pushing the canvas or preview out of view. Each pane keeps its own zoom, even when both show the same page, and one click focuses the copy of a page shown twice. Closing the page beside an empty pane ends the split, **Open in split view** works from a release's menu inside a pane, Ctrl-clicking a link opens it alone in a new tab, and opening a split keeps a previewed page in preview.
- 9ab33d1: Each Studio release now records user-facing release notes in `apps/studio/release-notes.json`, written by a low-cost OpenRouter model from the developer changelog when the release pull request is prepared. The side rail's update card shows them.
- 15cd258: Browser Back and Forward return to the Studio tab that showed each page instead of replacing the current tab. Refreshing Studio after confirming in its dialog no longer asks again. Recent keeps the Releases list and each release as separate entries. **Open in new tab** items and Recent rows are links again, so the browser can copy them or open them in a browser tab.
- Updated dependencies [340ec3b]
- Updated dependencies [0436203]
- Updated dependencies [e471f96]
  - @texivora/ui@0.7.0
  - @texivora/kernel@0.10.0
  - @texivora/backend@0.11.1
  - @texivora/page-renderer@0.1.3

## 0.12.1

### Patch Changes

- 0b5f6d8: Studio's presentational components are now composed at their call sites from small primitives that take children and native props, instead of templates configured by custom props. `ColorInput` in `@texivora/ui` is now a family of parts (`ColorInput`, `ColorInputTrigger`, `ColorInputSwatch`, `ColorInputValue`, `ColorInputContent` and `ColorInputTitle`), and a `SegmentedControl` (a radio group drawn as joined buttons) is added. Text alignment in the inspector uses it, so the arrow keys select an alignment. Nothing else changes for people using Studio.
- Updated dependencies [0b5f6d8]
  - @texivora/ui@0.6.0

## 0.12.0

### Minor Changes

- 9dace7c: Add parts to a project from Add to project in the project sidebar or the command menu, and restore archived parts there. Projects with more than one open part list their parts in the sidebar, where each can be renamed or archived. The header and the page list act on the open app, so Publish shows only in a Web app.

## 0.11.0

### Minor Changes

- 7ddce63: Replace project types with starting points. Creation asks for a starting point (Website, Web app with backend, Mobile app, Backend only or Blank), project types can no longer be changed, and new `part.add`, `part.archive`, `part.restore` and `part.rename` operations change a project's parts. Publishing and releases act on the Web app: the releases page moves to `/projects/$projectId/apps/$partId/releases` and release downloads to `/api/projects/$projectId/apps/$partId/releases/$releaseId/export`.

### Patch Changes

- Updated dependencies [7ddce63]
  - @texivora/kernel@0.9.0
  - @texivora/backend@0.11.0
  - @texivora/page-renderer@0.1.2

## 0.10.0

### Minor Changes

- 6a2dfca: Add project parts and targets. Pages belong to an app part, releases and the site address to its `site` target, and project types now add or archive parts. Studio pages move to `/projects/$projectId/apps/$partId/pages/$pageId`, and old links redirect.

### Patch Changes

- 90e2783: Escape closes the application icon picker again after choosing a custom monogram color.
- Updated dependencies [6a2dfca]
  - @texivora/kernel@0.8.0
  - @texivora/backend@0.10.0
  - @texivora/page-renderer@0.1.1

## 0.9.0

### Minor Changes

- 01e5125: Canvas selection respects groups: a click selects the outermost group and dragging moves it, double-click steps into a group, Ctrl/Cmd-click selects the element directly, and Shift-click toggles selection.

## 0.8.0

### Minor Changes

- e33c1e6: Publish sites automatically on save. The first save of a never-published project opens the publish dialog with auto publish on, the Publish button shows an icon with a tooltip while auto publish is on, publishing outcomes appear as short toasts, and Mod+Alt+P opens publishing.
- 7bf84df: Combine two or more shapes into one by union, subtract, intersect or exclude, from the canvas menu or the inspector. The shapes stay editable inside the combined shape, its operation can be changed in the inspector, and ungrouping splits it again. Published pages show the combined outline, with circles and rounded corners kept exact.
- 6a7fc07: Design pages in a device frame: Desktop, Laptop, Tablet or Phone. New pages and new projects' home pages start in Desktop (migration `0014`), and published pages fill the browser window instead of a fixed-width box.

  Pin elements to the left, right, center or both sides of their parent, so they follow the window on published pages. Moving and resizing keep the pins.

  Align elements to each other or to their parent, and distribute three or more evenly, from the inspector or with Alt shortcuts.

  Double-click the page to add text where you clicked, and double-click text to edit it in place.

  The inspector puts each setting on its own row, with the label on the left and the control on the right.
- 32a9328: Undo and redo page changes with the buttons beside Save or with `Mod+Z`, `Mod+Shift+Z` and `Mod+Y`.

  Combined shapes move as one: clicking any shape inside selects the whole shape, and double-clicking picks the shape inside.

  Line text up at the top, middle or bottom of its box, as well as left, center, right or justified, from icon toggles in the inspector.

  The live release is served at the site's main address only; its version address redirects there. Release previews in Studio follow their links to other pages, sections and outside addresses.

  On phones, the page builder shows a message that it does not work on mobile instead of a cramped editor.

  Device frames have icons, the active canvas view is highlighted, canvas menu shortcuts line up on the right, and the inspector no longer scrolls sideways.
- a4dd7e3: Rotate elements from the inspector or by dragging the handle above them, with Shift for 15 degree steps.

  Every color control uses a full color picker with opacity, which opens beside the inspector. Borders can be removed, and `Mod+A` selects everything on the page.

  Combined shapes with an action link from their outline on published pages.

  The live release is marked with a green dot, the project type moves into the project actions menu, Save is an icon button, and the floating inspector stays below the header.
- cc24c97: Store pages in the platform-neutral version 4 format, converting older pages on read so they look the same, and tell owners when a conversion changed something.
- 93985a1: Set a page's URL, search title and search description from the inspector. Published sites use them, and another page of the project cannot take the same URL.
- 06c9dfa: Publish a project's saved pages from the project header: choose a site address, see the public URL and whether saved changes are live, publish changes, unpublish and review the last ten releases.
- 8916b91: Download any release as a zip to host elsewhere, with a README on static hosting.
- 1f15ab9: Roll a site back by making an earlier release live from the publish dialog or the releases page. Rollback turns auto publish off, so the next save does not replace it.

  Every release has its own address while the site is published, such as `launch-v3.texivora.app` for release #3. New site addresses cannot end in `-v` and a number; sites that already have one keep it.

  The publish dialog has a fixed height and shows the five newest releases, with View all opening the project's releases page. The releases page, also linked from the project sidebar, lists every release and shows a read-only preview of each one.
- 95bca25: Selection, zoom and the focused pane stay out of the URL. Studio remembers them per page in this browser tab, along with unsaved drafts and each project's sidebar, so they survive reloads and never mix between projects.

  The header splits into two bars: tabs and search on top, and the open project's controls below. On tablets the inspector takes the bottom half and collapses downward, and the canvas tools stand on the right edge with quick properties beneath them.
- f58edfd: The save shortcut only saves when the Save button is enabled.

  The project sidebar stays open or hidden across pages, projects and reloads in a browser tab until you toggle it. It starts open on wide screens and hidden on phones, and only slides when you toggle it. Hovering a project in the rail previews it only while the sidebar is hidden.

  An open project's sidebar runs the full height of the window, and the header and canvas slide over to make room for it.

  The page name and page switcher sit above the page on the canvas instead of in the header, and split view's pane headers line up with the inspector header.

  The canvas view switcher shows which view is active, and Mod+Alt+1, 2 and 3 switch to the page, overview and split views.

  Choose the canvas view pages open in: your own default in Appearance settings, which a workspace and then a project can override. Migration `0013` adds the setting.

  Delete a page from the project sidebar, with its hover button or right-click menu.

### Patch Changes

- 704d638: Show why a page could not be loaded instead of a guess about permissions, show the cause of unexpected failures in local development, and apply pending local D1 migrations when the dev server starts or a migration file appears.
- 3f99166: Local development and browser tests no longer need Docker. Email sent locally stays in Wrangler's simulated Cloudflare email binding, viewable in its Local Explorer, instead of Mailpit. The `mailpit` delivery mode and `MAILPIT_URL` are removed.
- afea96a: Add `@texivora/page-renderer`, which computes element styles, content-sized page height and section anchors, and renders a page document to escaped static HTML and a deterministic stylesheet for publishing. Studio's canvas now takes its element styles from it, with no visible change.
- 405df35: Keep production publishing off until the sites bucket is set up, and document how to set it up and how published sites are isolated.
- 4f69401: Signing out clears unsaved drafts and undo history from the browser tab, and closing a project's tab forgets its session. Each page keeps its own undo history and zoom while switching pages. Resizing text while editing it keeps the new text. The page name and page switcher move from above the canvas into the project bar.

  Elements pinned to both sides keep their size, and published pages place bottom and center pins at the bottom and middle of the window. Nested combined shapes open one level at a time and keep their parts in place, and links to a part of a combined shape go to the whole shape.

  Older site addresses that look like version addresses keep working. An automatic publish no longer undoes a rollback, a page that replaces a deleted Home keeps one address, and changing a published project to CMS or API/backend takes its site offline.
- 11e2cc8: Scale the editable shapes inside combined geometry when resizing with handles or inspector dimensions, including nested combinations and live drag previews.

  Replace the entire Studio builder on phones with a full-screen unsupported message, without a header, navigation, editor controls or command shortcuts.

  Fit a combined shape's box to the outline it makes, so it selects, moves and resizes by the new shape. The shapes it was made from no longer show outlines or catch clicks until you double-click into it. Combined shapes inside another combined shape no longer paint over the result, so combining combined shapes shows the new outline.
- ddfbe6e: Add site publishing operations. Migration `0009` adds page and site slugs, a live release pointer and `project_releases`. `renderSite` renders every saved page, its stylesheet and a 404 page, and the backend's `project.publish`, `project.unpublish` and `project_releases.list` store releases in the optional `SITES` R2 bucket, which Studio binds locally.
- Updated dependencies [e33c1e6]
- Updated dependencies [7bf84df]
- Updated dependencies [6a7fc07]
- Updated dependencies [704d638]
- Updated dependencies [32a9328]
- Updated dependencies [a4dd7e3]
- Updated dependencies [3f99166]
- Updated dependencies [cc24c97]
- Updated dependencies [afea96a]
- Updated dependencies [93985a1]
- Updated dependencies [06c9dfa]
- Updated dependencies [8916b91]
- Updated dependencies [1f15ab9]
- Updated dependencies [4f69401]
- Updated dependencies [11e2cc8]
- Updated dependencies [ddfbe6e]
- Updated dependencies [7fe650f]
- Updated dependencies [f58edfd]
  - @texivora/backend@0.9.0
  - @texivora/ui@0.5.0
  - @texivora/kernel@0.7.0
  - @texivora/page-renderer@0.1.0

## 0.7.0

### Minor Changes

- c50768f: Make the page editor usable for building a basic landing page. Add a Layers hierarchy with renaming, reordering and a context menu, grouping, Ctrl/Cmd-click and Shift-drag marquee selection, snapping and spacing guides, and inspector controls for appearance, typography, page sizing and page or link click actions. Overview pages can be moved by their background, panned with the middle mouse button, drawn on directly, and added or deleted from a context menu without losing drafts. Split panes choose any page, including the same page, and can be closed. Fix shape placement at the drop position, make view switches icon-only and animate the inspector.

### Patch Changes

- 6e8c8da: Group and reorder layers using the edited page's canvas in Overview and Split view, keep new groups inside the card that holds the selection, let a click in preview follow the deepest element with an action, and scroll `#name` section links to the layer with that name.
- 3a1b04b: Make Studio search an input-style button with its keyboard shortcut, keep the page title for screen readers only, and animate the project sidebar open and closed.
- Updated dependencies [338dd87]
- Updated dependencies [75bd312]
  - @texivora/kernel@0.6.0
  - @texivora/backend@0.8.0

## 0.6.0

### Minor Changes

- 4d1b86c: Add owner-scoped draft pages with a starter Home page, validated container/text/button documents, immutable save revisions and atomic audit. Application and Static site projects open a page canvas with an inspector, page creation and renaming, structural editing and preview. Preserve drafts through settings overlays, reject stale and cross-project saves, and retain stored pages while unsupported project profiles pause editing.
- 0375638: Add global Studio tabs with an authorized command picker and in-memory draft retention, a hidden-by-default canvas project sidebar with pin/hover navigation, cursor-centered modifier-wheel zoom, automatic page fit, and independent split panes with page preview cards. Add Shift multi-selection, group drag and context actions, and native TanStack keycap formatting. Export shared shadcn Command primitives. No page-document or database migration is required.
- 1f4f179: Use clean masked settings URLs with a single Studio overlay. Preserve the current page and unsaved drafts while switching settings sections, restore the underlying URL on close, and support direct links and older appended settings URLs.
- f964b5e: Add version 2 page geometry, rectangles and circles, free placement, React DnD movement/drop targets and pointer resize, numeric dimensions and spacing with CSS units, Page/Overview/Split view canvas modes and TanStack keyboard shortcuts. Read legacy page revisions through a validated conversion that preserves IDs, text, hierarchy and spacing; subsequent saves append version 2 snapshots without rewriting history. Replace dedicated button elements with labeled shapes. Keep draft authorization and revision checks in place.
- c29c092: Unify the Studio header with scrolling tabs, page switching and global search. Add a no-tabs start screen, middle-click and close-all, global creation commands and contextual keyboard shortcuts with a Settings reference. Fix page creation across sidebar and command entry points, preserve draggable Overview board positions, constrain canvas dragging and allow direct resumption of paused page workspaces. No data migration is required.

### Patch Changes

- 2e9d67b: Unify the editor header, move element tools into a floating bottom toolbar, and replace inspector dropdowns with compact visual choices. Add a floating quick-inspector rail and properties card when the sidebar is collapsed, with URL-owned presentation state and shared draft editing. Move project settings and sharing into an icon-labeled overflow menu while preserving the current page and selection.
- df5720d: Keep page naming and switching available on compact screens, and commit nested canvas-margin drops at the position shown by the bounded preview.
- 8d93479: Reject oversized image uploads with the intended 413 response without explicitly cancelling the inbound HTTP transport. Preserve bounded reads and cancellation of oversized remote downloads.
- 1f4f179: List workspace projects with icons and direct navigation to the existing Projects settings section. Preserve workspace return context with desktop/mobile back controls, including refresh and browser history.
- Updated dependencies [4d1b86c]
- Updated dependencies [0375638]
- Updated dependencies [8d93479]
- Updated dependencies [f964b5e]
  - @texivora/kernel@0.5.0
  - @texivora/backend@0.7.0
  - @texivora/ui@0.4.0

## 0.5.0

### Minor Changes

- ed14969: Introduce project profiles, revision-checked type changes and multistep project creation with workspace project navigation. Preserve existing application IDs, grants and plugin data through an additive migration, redirect legacy application links and disable unsupported Notes execution without deleting records. Project editors remain subsequent work.

### Patch Changes

- d62488c: Run silent version refresh from each auth form and retry the readiness check when that form hydrates, while preserving protections for entered credentials, focused fields and repeated reloads.
- 25ef2b0: Derive project creation's current workspace from route scope instead of copying it into form state. Offer workspace selection only on unscoped list pages.
- a703a9d: Add a workspace-selection step, inline workspace creation and a workspace dropdown to project creation while preserving project drafts and the current page.

  Replace default validation messages for workspace/project names, descriptions and application URLs with actionable text.
- d6b0419: Allow explicit public cross-app origins for isolated previews and browser-test builds while retaining default development and production URLs.
- ab6437a: Render the page-error retry action as a React component so failed background queries do not trigger an invalid-hook crash. Preserve navigation to sign-in after session expiration.
- a16e9cd: Open project creation over the current Studio page from every New project entry point. Keep workspace selection in the creation draft and preserve the underlying page and URL view state when closing.
- 0cabd08: Refine project creation with module-level Multi-step Form definitions and a shared form layout, header back navigation, and visual confirmation for project type changes. Organize Studio support components by responsibility and use pointer cursors for interactive controls.
- f819c7e: Keep project identity in its tools sidebar, preserve the originating page beneath settings, and include project type and sharing controls in Manage project. Scope creation drafts to the router and reset them through navigation without React effects.
- 0e99137: Make the project tools sidebar span the full desktop viewport, keep the workspace rail fixed, and consistently render compact project navigation with working tooltips. Align the project title with the workspace switcher.
- 5cf4885: Use a centered, consistent rail selection highlight for the active project, preserve icon size, and expose the current project to assistive technology. Highlight All projects only on its list views.
- ef0b784: Standardize workspace, project and Appearance settings with reusable sections, headings, bordered groups and responsive label/control rows.
- 7fb0a10: Initialize feedback controls before accepting interaction, wait for hydration before silent version refresh checks, and preserve project type confirmations in workspace settings.
- Updated dependencies [a703a9d]
- Updated dependencies [0cabd08]
- Updated dependencies [ed14969]
- Updated dependencies [f819c7e]
- Updated dependencies [ef0b784]
  - @texivora/kernel@0.4.0
  - @texivora/ui@0.3.2
  - @texivora/backend@0.6.0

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
