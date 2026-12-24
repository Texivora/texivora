import type { useSettings } from './use-settings';

/** What each settings section is called. */
export const sectionLabels = {
  agents: 'Agents',
  appearance: 'Appearance',
  applications: 'Projects',
  keybindings: 'Keyboard shortcuts',
  workspaces: 'Workspaces',
} satisfies Record<ReturnType<typeof useSettings>['section'], string>;
