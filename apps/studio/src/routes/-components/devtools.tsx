import { ReactLayoutDevtoolsContent } from '@jfdevelops/react-layout-devtools-react';
import { aiDevtoolsPlugin } from '@tanstack/react-ai-devtools';
import { TanStackDevtools } from '@tanstack/react-devtools';
import { formDevtoolsPlugin } from '@tanstack/react-form-devtools';
import { ReactQueryDevtoolsPanel } from '@tanstack/react-query-devtools';
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools';
import { PluginInspectorPanel } from '@texivora/plugin-sdk-devtools-react';
import { pluginInspector } from '../../lib/plugin-inspector';
import { authLayouts } from '../_auth/-layout';
import { studioLayouts } from '../_studio/-layout';

export default function DevelopmentDevtools() {
  return (
    <TanStackDevtools
      config={{ position: 'bottom-right' }}
      eventBusConfig={{ connectToServerBus: true }}
      plugins={[
        { name: 'TanStack Router', render: <TanStackRouterDevtoolsPanel /> },
        { name: 'TanStack Query', render: <ReactQueryDevtoolsPanel /> },
        {
          name: 'Plugins',
          render: pluginInspector ? (
            <PluginInspectorPanel inspector={pluginInspector} />
          ) : (
            <p>Only during development.</p>
          ),
        },
        formDevtoolsPlugin(),
        aiDevtoolsPlugin(),
        {
          name: 'React Layout · Studio',
          render: (
            <ReactLayoutDevtoolsContent
              source={studioLayouts}
              storageKey='texivora-studio-layouts'
            />
          ),
        },
        {
          name: 'React Layout · Auth',
          render: (
            <ReactLayoutDevtoolsContent
              source={authLayouts}
              storageKey='texivora-auth-layouts'
            />
          ),
        },
      ]}
    />
  );
}
