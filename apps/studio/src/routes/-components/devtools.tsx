import { ReactLayoutDevtoolsContent } from '@jfdevelops/react-layout-devtools-react';
import { aiDevtoolsPlugin } from '@tanstack/react-ai-devtools';
import { TanStackDevtools } from '@tanstack/react-devtools';
import { formDevtoolsPlugin } from '@tanstack/react-form-devtools';
import { ReactQueryDevtoolsPanel } from '@tanstack/react-query-devtools';
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools';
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
