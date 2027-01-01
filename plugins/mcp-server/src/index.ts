import * as actionRowUi from '@texivora/action-row-ui-plugin';
import { agentTool, core, toolSteps } from '@texivora/core-plugin';
import { defineFeaturePlugin } from '@texivora/define-plugin';
import * as settingsUi from '@texivora/settings-ui-plugin';
import { sidebar } from '@texivora/sidebar-plugin';
import { SidebarItem } from '@texivora/sidebar-ui-plugin';
import { tabLink } from '@texivora/tab-link-plugin';
import { screenLoadingProps, screenProps, tabs } from '@texivora/tabs-plugin';
import { z } from 'zod';

export const savedTool = agentTool.extend({
  /** Whether agents get it. */
  isOn: z.boolean().meta({ title: 'Agents can use it' }),
});
export type SavedTool = z.infer<typeof savedTool>;

/** One that was not saved before has no ID yet. */
export const toolDraft = agentTool.extend({
  id: agentTool.shape.id.optional(),
  steps: toolSteps,
});
export type ToolDraft = z.infer<typeof toolDraft>;

const toolId = agentTool.pick({ id: true });

/** An MCP server for a project, with tools that people put together. */
export const mcpServer = defineFeaturePlugin({
  name: 'MCP server',
  about: {
    description:
      'Gives a project an MCP server of its own, with tools for agents that you make from what your plugins can do.',
  },
  uses: {
    core,
    sidebar,
    sidebarItem: SidebarItem,
    tabLink,
    tabs,
    ...actionRowUi,
    ...settingsUi,
  },
  queries: {
    list: { label: 'See the tools for agents', output: z.array(savedTool) },
    offered: {
      label: 'List the tools that agents get',
      output: z.array(agentTool),
      internal: true,
    },
  },
  actions: {
    save: { label: 'Make tools for agents', input: toolDraft },
    setOn: {
      label: 'Turn tools for agents on and off',
      input: savedTool.pick({ id: true, isOn: true }),
    },
    remove: { label: 'Remove tools for agents', input: toolId },
  },
  components: {
    screen: { props: screenProps },
    loading: { props: screenLoadingProps },
    loadingActions: { props: screenLoadingProps },
  },
  contributes: ({ core, sidebar, sidebarItem, tabLink, tabs }, own) => [
    core.agentTools.add({
      key: 'project',
      lists: own.offered,
      screen: 'mcp',
    }),
    tabs.screens.add({
      key: 'mcp',
      needs: own.list,
      title: 'MCP server',
      summary: 'Tools that agents can use',
      icon: 'bot',
      view: own.screen,
      loading: own.loading,
      loadingActions: own.loadingActions,
    }),
    sidebar.project.add({
      key: 'mcp',
      needs: own.list,
      label: 'MCP server',
      view: tabLink.link.with({
        opens: 'mcp',
        item: sidebarItem.with({ label: 'MCP server', icon: 'bot' }),
      }),
    }),
  ],
});
