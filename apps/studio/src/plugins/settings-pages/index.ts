import * as actionRowUi from '@texivora/action-row-ui-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';
import { studio } from '@texivora/studio-plugin';

/** The pages of the settings that Studio still draws. */
export const settingsPages = defineFeaturePlugin({
  name: 'Settings pages',
  about: {
    description: 'The pages of your settings and of a workspace.',
  },
  uses: { studio, ...actionRowUi },
  components: {
    agents: {},
    appearance: {},
    keyboardShortcuts: {},
    projects: {},
    workspaces: {},
  },
  contributes: ({ studio: { settingsPages } }, own) => [
    settingsPages.add({
      key: 'agents',
      label: 'Agents',
      description: 'Let the agent you already use work in Texivora for you.',
      icon: 'bot',
      view: own.agents,
    }),
    settingsPages.add({
      key: 'appearance',
      label: 'Appearance',
      description: 'Personalize how Studio looks.',
      icon: 'palette',
      view: own.appearance,
    }),
    settingsPages.add({
      key: 'keybindings',
      label: 'Keyboard shortcuts',
      description: 'Keyboard controls available in Studio.',
      icon: 'keyboard',
      view: own.keyboardShortcuts,
    }),
    settingsPages.add({
      key: 'applications',
      label: 'Projects',
      description:
        'Manage your applications, their details and external connections.',
      icon: 'boxes',
      view: own.projects,
    }),
    settingsPages.add({
      key: 'workspaces',
      label: 'Workspaces',
      description: 'Manage the spaces where your applications live.',
      icon: 'layers',
      view: own.workspaces,
    }),
  ],
});
