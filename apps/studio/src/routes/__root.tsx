import { createRootRouteWithContext, HeadContent, Outlet, Scripts } from '@tanstack/react-router';

import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';

import stylesheet from '../styles/app.css?url';

import { RootError } from './-components/error';

import { NotFound } from './-components/not-found';

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Studio · Management Platform' },
    ],
    links: [{ rel: 'stylesheet', href: stylesheet }],
  }),
  component: Root,
  errorComponent: RootError,
  notFoundComponent: NotFound,
});

function Root() {
  const { queryClient } = Route.useRouteContext();

  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <QueryClientProvider client={queryClient}>
          <Outlet />
        </QueryClientProvider>
        <Scripts />
      </body>
    </html>
  );
}
