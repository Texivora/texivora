# @texivora/mcp-server-plugin

## 0.2.9

### Patch Changes

- f3ec2c9: Choose allowed file types or extensions for each upload input in a project MCP tool. Agents see the rules before they upload, and Texivora checks them at upload and when the tool runs.
- Updated dependencies [f3ec2c9]
  - @texivora/core-plugin@0.16.1

## 0.2.8

### Patch Changes

- 44d1235: Show project files as cards with icons from their viewers. Fix the error that could turn off file viewers while preloading a file.

  Use Studio’s shared project pane layout for plugin screens. Place each screen’s controls, including Upload in Files and New tool in MCP server, in the project bar.
- Updated dependencies [44d1235]
  - @texivora/tabs-plugin@0.5.0
  - @texivora/tab-link-plugin@0.1.19

## 0.2.7

### Patch Changes

- Updated dependencies [3abf8c3]
  - @texivora/core-plugin@0.16.0

## 0.2.6

### Patch Changes

- 332eb49: Use the plugin SDK that lets a UI plugin draw an image
- Updated dependencies [332eb49]
  - @texivora/action-row-ui-plugin@0.1.10
  - @texivora/base-ui-plugin@0.9.1
  - @texivora/core-plugin@0.15.1
  - @texivora/define-plugin@0.0.5
  - @texivora/settings-ui-plugin@0.2.10
  - @texivora/sidebar-plugin@0.5.1
  - @texivora/sidebar-ui-plugin@0.1.16
  - @texivora/tab-link-plugin@0.1.18
  - @texivora/tabs-plugin@0.4.3

## 0.2.5

### Patch Changes

- Updated dependencies [63b35e2]
  - @texivora/core-plugin@0.15.0

## 0.2.4

### Patch Changes

- Updated dependencies [883e6eb]
  - @texivora/sidebar-plugin@0.5.0

## 0.2.3

### Patch Changes

- Updated dependencies [f0556ec]
  - @texivora/base-ui-plugin@0.9.0
  - @texivora/tabs-plugin@0.4.2
  - @texivora/action-row-ui-plugin@0.1.9
  - @texivora/settings-ui-plugin@0.2.9
  - @texivora/sidebar-ui-plugin@0.1.15
  - @texivora/tab-link-plugin@0.1.17
  - @texivora/sidebar-plugin@0.4.10

## 0.2.2

### Patch Changes

- 7c1b6b0: Use the plugin SDK 0.27, in which plugins use each other on the server
- Updated dependencies [7c1b6b0]
  - @texivora/define-plugin@0.0.4
  - @texivora/sidebar-plugin@0.4.9
  - @texivora/tab-link-plugin@0.1.16
  - @texivora/tabs-plugin@0.4.1
  - @texivora/action-row-ui-plugin@0.1.8
  - @texivora/base-ui-plugin@0.8.1
  - @texivora/settings-ui-plugin@0.2.8
  - @texivora/sidebar-ui-plugin@0.1.14
  - @texivora/core-plugin@0.14.1

## 0.2.1

### Patch Changes

- Updated dependencies [7c1b6b0]
  - @texivora/core-plugin@0.14.0

## 0.2.0

### Minor Changes

- cc941a9: A tool for agents can ask first: what an agent wants to do with it waits until someone accepts it

### Patch Changes

- Updated dependencies [cc941a9]
  - @texivora/core-plugin@0.13.0

## 0.1.0

### Minor Changes

- 4fc51fb: A project has an MCP server of its own, with tools for agents that you make from what your plugins can do

### Patch Changes

- Updated dependencies [4fc51fb]
  - @texivora/core-plugin@0.12.0
