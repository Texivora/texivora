import { core, refreshInput, type versions } from '@texivora/core-plugin';
import { isSamePlugin, UnknownCapabilityError } from '@texivora/plugin-sdk';
import { type PluginCall, PluginHost } from '@texivora/plugin-sdk-react';
import { type ReactNode, useCallback } from 'react';
import type { z } from 'zod';
import { pluginInspector } from '../../../../lib/plugin-inspector';
import { includedFeatures } from '../../../../lib/plugins';
import { fetchDeployedVersion, studioVersion } from '../../../../lib/version';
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

/** Lets everything inside it draw plugins, and answers what they ask Studio. */
export function StudioPlugins({ children }: { children: ReactNode }) {
  const { reload } = useStudioTabs();
  const run = useCallback(
    async ({ plugin, kind, name, input }: PluginCall) => {
      if (!isSamePlugin(plugin, core)) {
        throw new UnknownCapabilityError();
      }

      switch (`${kind} ${name}`) {
        case 'query versions':
          return readVersions();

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
