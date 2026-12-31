import { useQueryClient } from '@tanstack/react-query';
import {
  acceptCallInput,
  closeNoticeInput,
  core,
  discardCallInput,
  news,
  refreshInput,
  toolChoicesInput,
  type versions,
} from '@texivora/core-plugin';
import { views as notificationViews } from '@texivora/notifications-plugin/views';
import { isSamePlugin, UnknownCapabilityError } from '@texivora/plugin-sdk';
import {
  type AskedCapability,
  type HostedPlugin,
  type HostFiles,
  type PluginCall,
  PluginHost,
} from '@texivora/plugin-sdk-react';
import { search } from '@texivora/search-plugin';
import { views as sidebarViews } from '@texivora/sidebar-plugin/views';
import { views as tabLinkViews } from '@texivora/tab-link-plugin/views';
import { openInput, screenAddress, tabs } from '@texivora/tabs-plugin';
import { type ReactNode, useCallback, useMemo } from 'react';
import { z } from 'zod';
import { pluginInspector } from '../../../../lib/plugin-inspector';
import {
  builtInId,
  grantableActions,
  hostedPlugins,
} from '../../../../lib/plugins';
import { usePluginsOn } from '../../../../lib/plugins-off';
import { fetchDeployedVersion, studioVersion } from '../../../../lib/version';
import { views as activityScreenViews } from '../../../../plugins/activity-screen/views';
import { views as assetsScreenViews } from '../../../../plugins/assets-screen/views';
import { views as brandingViews } from '../../../../plugins/branding/views';
import { views as canvasToolViews } from '../../../../plugins/canvas-tools/views';
import { views as contentScreenViews } from '../../../../plugins/content-screen/views';
import { views as dataScreenViews } from '../../../../plugins/data-screen/views';
import { views as inspectorSectionViews } from '../../../../plugins/inspector-sections/views';
import { views as notificationListViews } from '../../../../plugins/notification-list/views';
import { views as projectScreenViews } from '../../../../plugins/project-screens/views';
import { views as projectViews } from '../../../../plugins/projects/views';
import { views as recentViews } from '../../../../plugins/recent/views';
import { views as settingsPageViews } from '../../../../plugins/settings-pages/views';
import { views as layoutViews } from '../../../../plugins/studio-layout/views';
import { views as themeScreenViews } from '../../../../plugins/theme-screen/views';
import { workspaces } from '../../../../plugins/workspaces';
import {
  acceptWaitingCall,
  discardWaitingCall,
  getToolParts,
  getWaitingCalls,
  runProjectPlugin,
  runWorkspacePlugin,
} from '../../../../server/functions';
import { hasUnsavedForms } from '../../-hooks/unsaved-form';
import { addNotice, closeNotice } from '../../-utils/notices';
import { noticeSeconds } from '../../-utils/notify';
import { pluginFiles } from '../../-utils/plugin-files';
import { draftKeys } from '../../-utils/studio-session';
import { flushAutosave } from '../../projects/-components/editor/autosave';
import { useAllowsIn } from '../../projects/-hooks/project-access';
import { refreshSites } from '../../projects/-utils/domains';
import { fontsQueryOptions } from '../../projects/-utils/fonts';
import { tellPublished } from '../../projects/-utils/releases';
import { views as coreViews } from '../shell/page';
import { useStudioTabs } from '../tabs/state';
import { handlePluginFailure } from './plugin-failure';

/**
 * What Studio draws itself, as that uses code from here. The sidebar and its
 * links are here because each project shows them at once, and what loads later
 * would leave them empty for a moment.
 */
const ownPlugins: readonly HostedPlugin[] = [
  assetsScreenViews,
  brandingViews,
  canvasToolViews,
  coreViews,
  contentScreenViews,
  dataScreenViews,
  activityScreenViews,
  inspectorSectionViews,
  layoutViews,
  notificationListViews,
  // It says why others can't be drawn.
  notificationViews,
  projectScreenViews,
  projectViews,
  { plugin: workspaces },
  recentViews,
  settingsPageViews,
  sidebarViews,
  tabLinkViews,
  themeScreenViews,
];

const studioPlugins = [
  ...hostedPlugins.filter(
    ({ plugin }) => !ownPlugins.some((own) => isSamePlugin(own.plugin, plugin)),
  ),
  ...ownPlugins,
];

async function readVersions() {
  const { version, notes, earlier } = await fetchDeployedVersion();

  return {
    name: 'Studio',
    running: studioVersion,
    newest: version,
    notes,
    earlier,
  } satisfies z.infer<typeof versions>;
}

/** Answers what plugins ask Studio itself. */
function useStudioRun() {
  const { reload, openTab, setCommandOpen } = useStudioTabs();

  return useCallback(
    async ({ plugin, kind, name, input }: PluginCall) => {
      if (isSamePlugin(plugin, tabs) && name === 'open') {
        return openTab(screenAddress(openInput.parse(input)));
      }

      if (isSamePlugin(plugin, search) && name === 'open') {
        return setCommandOpen(true);
      }

      if (!isSamePlugin(plugin, core)) {
        throw new UnknownCapabilityError();
      }

      switch (`${kind} ${name}`) {
        case 'query versions':
          return readVersions();

        case 'query actions':
          return grantableActions;

        case 'action refresh': {
          const { evenUnsaved } = refreshInput.parse(input);
          await flushAutosave();

          if (hasUnsavedForms() && !evenUnsaved) {
            return 'lost';
          }

          if (draftKeys().length > 0 && !evenUnsaved) {
            return 'kept';
          }

          reload();

          return 'refreshing';
        }

        case 'action notify': {
          const told = news.parse(input);

          return addNotice({ ...told, stays: noticeSeconds[told.type] });
        }

        case 'action closeNotice':
          return closeNotice(closeNoticeInput.parse(input).id);

        default:
          throw new UnknownCapabilityError();
      }
    },
    [reload, openTab, setCommandOpen],
  );
}

/** Lets everything inside it draw plugins, and answers what they ask Studio. */
export function StudioPlugins({ children }: { children: ReactNode }) {
  const run = useStudioRun();

  return (
    <PluginHost
      plugins={usePluginsOn(studioPlugins)}
      run={run}
      onFailure={handlePluginFailure}
      observer={pluginInspector?.observer}
    >
      {children}
    </PluginHost>
  );
}

/** What someone can choose for a value, from a query of its plugin. */
async function readChoices(
  projectId: string,
  { pluginId, from }: z.infer<typeof toolChoicesInput>,
) {
  const { answer } = await runProjectPlugin({
    data: {
      projectId,
      pluginId,
      request: { kind: 'query', name: from.query },
    },
  });

  return z
    .array(z.record(z.string(), z.unknown()))
    .parse(answer)
    .map((item) => ({
      value: String(item[from.value]),
      label: String(item[from.label]),
    }));
}

/** What only makes sense in a project, for the plugins that are drawn there. */
const projectCalls = [
  'toolParts',
  'toolChoices',
  'waitingCalls',
  'acceptCall',
  'discardCall',
];

function isAboutProject(name: string) {
  return projectCalls.includes(name);
}

type ServerCall = {
  pluginId: string;
  request: Pick<PluginCall, 'kind' | 'name' | 'input'>;
};

/** The same, where the plugins that everyone has also use their servers. */
function ServerPlugins({
  runOnServer,
  askProject,
  files,
  allows,
  children,
}: {
  runOnServer: (call: ServerCall) => Promise<unknown>;
  /** Answers what plugins ask the core about the project they are in. */
  askProject?: (name: string, input: unknown) => Promise<unknown>;
  files?: HostFiles;
  allows?: (capability: AskedCapability) => boolean;
  children: ReactNode;
}) {
  const runStudio = useStudioRun();
  const run = useCallback(
    async (call: PluginCall) => {
      const { plugin, kind, name, input } = call;
      const pluginId = builtInId(plugin);

      if (askProject && isSamePlugin(plugin, core) && isAboutProject(name)) {
        return askProject(name, input);
      }

      if (
        plugin[kind === 'query' ? 'queries' : 'actions']?.[name]?.browser ||
        isSamePlugin(plugin, core) ||
        !pluginId
      ) {
        return runStudio(call);
      }

      try {
        return await runOnServer({ pluginId, request: { kind, name, input } });
      } catch (cause) {
        // Only the message of an error gets here from the server. It is written
        // for people, so the plugin can show it.
        throw cause instanceof Error
          ? Object.assign(new Error(cause.message, { cause }), {
              plugin: plugin.name,
              kind,
              part: name,
              step: 'running',
              reason: cause.message,
            })
          : cause;
      }
    },
    [runStudio, runOnServer, askProject],
  );

  return (
    <PluginHost
      plugins={usePluginsOn(studioPlugins)}
      run={run}
      onFailure={handlePluginFailure}
      files={files}
      allows={allows}
      observer={pluginInspector?.observer}
    >
      {children}
    </PluginHost>
  );
}

/** For the settings of one workspace, which only its owner can use. */
export function WorkspacePlugins({
  workspaceId,
  children,
}: {
  workspaceId: string;
  children: ReactNode;
}) {
  const runOnServer = useCallback(
    (call: ServerCall) =>
      runWorkspacePlugin({ data: { workspaceId, ...call } }),
    [workspaceId],
  );

  return <ServerPlugins runOnServer={runOnServer}>{children}</ServerPlugins>;
}

/** For one project, and everyone who can see it. */
export function ProjectPlugins({
  projectId,
  children,
}: {
  projectId: string;
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const runOnServer = useCallback(
    async (call: ServerCall) => {
      const { answer, autoPublish } = await runProjectPlugin({
        data: { projectId, ...call },
      });

      // It may have changed what a site shows, or even published it.
      if (call.request.kind === 'action') {
        void refreshSites(queryClient, projectId);
        void queryClient.invalidateQueries({
          queryKey: fontsQueryOptions(projectId).queryKey,
        });
        tellPublished('Saved', autoPublish);
      }

      return answer;
    },
    [projectId, queryClient],
  );
  const askProject = useCallback(
    async (name: string, input: unknown) => {
      switch (name) {
        case 'toolParts':
          return getToolParts({ data: { projectId } });
        case 'waitingCalls':
          return getWaitingCalls({ data: { projectId } });
        case 'acceptCall':
          return acceptWaitingCall({
            data: { projectId, ...acceptCallInput.parse(input) },
          });
        case 'discardCall':
          return discardWaitingCall({
            data: { projectId, ...discardCallInput.parse(input) },
          });
        default:
          return readChoices(projectId, toolChoicesInput.parse(input));
      }
    },
    [projectId],
  );
  const files = useMemo(() => pluginFiles(projectId), [projectId]);

  return (
    <ServerPlugins
      runOnServer={runOnServer}
      askProject={askProject}
      files={files}
      allows={useAllowsIn(projectId)}
    >
      {children}
    </ServerPlugins>
  );
}
