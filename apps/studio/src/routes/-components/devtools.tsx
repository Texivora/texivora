import { TanStackDevtools } from '@tanstack/react-devtools';

import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools';

import { ReactQueryDevtoolsPanel } from '@tanstack/react-query-devtools';

import { formDevtoolsPlugin } from '@tanstack/react-form-devtools';

import { ReactLayoutDevtoolsContent } from '@jfdevelops/react-layout-devtools-react';

import { studioLayouts } from '../studio/-layout';

import { authLayouts } from '../_auth/-layout';

export default function DevelopmentDevtools() {
  return (
    <TanStackDevtools
      config={{ position: 'bottom-right' }}
      plugins={[
        { name: 'TanStack Router', render: <TanStackRouterDevtoolsPanel /> },
        { name: 'TanStack Query', render: <ReactQueryDevtoolsPanel /> },
        formDevtoolsPlugin(),
        {
          name: 'React Layout · Studio',
          render: <ReactLayoutDevtoolsContent source={studioLayouts} storageKey="texivora-studio-layouts" />,
        },
        { name: 'React Layout · Auth', render: <ReactLayoutDevtoolsContent source={authLayouts} storageKey="texivora-auth-layouts" /> },
      ]}
    />
  );
}
