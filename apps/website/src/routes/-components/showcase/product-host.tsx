import { views as baseViews } from '@texivora/base-ui-plugin/views';
import { type HostedPlugin, PluginHost } from '@texivora/plugin-sdk-react';
import type { ReactNode } from 'react';

const plugins: readonly HostedPlugin[] = baseViews;

/** Nothing on this site asks a plugin for something. */
async function run() {}

/** Draws the UI plugins that Studio is made of, without Studio. */
export function ProductHost({ children }: { children: ReactNode }) {
  return (
    <PluginHost plugins={plugins} run={run}>
      {children}
    </PluginHost>
  );
}
