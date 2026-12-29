import { icons } from './icons';
import { themeToggle } from './index';

/**
 * The versions that projects can have, newest first. To change what the plugin
 * does, add a version before the others, which stay for the projects that
 * installed them.
 */
export const releases = [
  {
    id: '04681cd5-bbb9-458a-ad5e-b558c5611fb7',
    version: '0.1.0',
    plugin: themeToggle,
    icons,
  },
];
