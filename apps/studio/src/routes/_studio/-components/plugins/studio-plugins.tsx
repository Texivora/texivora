import { core, refreshInput, type versions } from '@texivora/core-plugin';
import { isSamePlugin, UnknownCapabilityError } from '@texivora/plugin-sdk';
import { type PluginCall, PluginHost } from '@texivora/plugin-sdk-react';
import { type ReactNode, useCallback } from 'react';
import type { z } from 'zod';
import { pluginInspector } from '../../../../lib/plugin-inspector';
import {
  builtInId,
  grantableActions,
  includedFeatures,
} from '../../../../lib/plugins';
import { fetchDeployedVersion, studioVersion } from '../../../../lib/version';
import { runWorkspacePlugin } from '../../../../server/functions';
import { hasUnsavedForms } from '../../-hooks/unsaved-form';
import { draftKeys } from '../../-utils/studio-session';
import { flushAutosave } from '../../projects/-components/editor/autosave';
import { useStudioTabs } from '../tabs/state';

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
  const { reload } = useStudioTabs();

  return useCallback(
    async ({ plugin, kind, name, input }: PluginCall) => {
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

        default:
          throw new UnknownCapabilityError();
      }
    },
    [reload],
  );
}

/** Lets everything inside it draw plugins, and answers what they ask Studio. */
export function StudioPlugins({ children }: { children: ReactNode }) {
  const run = useStudioRun();

  return (
    <PluginHost
      plugins={includedFeatures}
      run={run}
      observer={pluginInspector?.observer}
    >
      {children}
    </PluginHost>
  );
}

/**
 * The same for the settings of one workspace, where the plugins that every
 * workspace has can also use their servers. Only its owner can.
 */
export function WorkspacePlugins({
  workspaceId,
  children,
}: {
  workspaceId: string;
  children: ReactNode;
}) {
  const runStudio = useStudioRun();
  const run = useCallback(
    async (call: PluginCall) => {
      const { plugin, kind, name, input } = call;
      const pluginId = builtInId(plugin);

      if (isSamePlugin(plugin, core) || !pluginId) {
        return runStudio(call);
      }

      try {
        return await runWorkspacePlugin({
          data: { workspaceId, pluginId, request: { kind, name, input } },
        });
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
    [runStudio, workspaceId],
  );

  return (
    <PluginHost
      plugins={includedFeatures}
      run={run}
      observer={pluginInspector?.observer}
    >
      {children}
    </PluginHost>
  );
}
