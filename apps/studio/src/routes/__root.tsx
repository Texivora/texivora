import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  ClientOnly,
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
} from '@tanstack/react-router';
import { Toaster } from '@texivora/ui/components/sonner';
import { faviconLinks } from '@texivora/ui/lib/favicon';
import { lazy, Suspense, useEffect, useState } from 'react';
import stylesheet from '../styles/app.css?url';
import type { createProjectCreation } from './_studio/-components/projects/creation/instance';
import { RootError } from './-components/error';
import { NotFound } from './-components/not-found';

const Devtools = import.meta.env.DEV
  ? lazy(() => import('./-components/devtools'))
  : null;

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
  projectCreation: ReturnType<typeof createProjectCreation>;
}>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Texivora' },
    ],
    links: [{ rel: 'stylesheet', href: stylesheet }, ...faviconLinks],
  }),
  component: Root,
  errorComponent: RootError,
  notFoundComponent: NotFound,
});

function Root() {
  const { queryClient } = Route.useRouteContext();
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  return (
    <html lang='en' data-hydrated={hydrated}>
      <head>
        <HeadContent />
      </head>
      <body>
        <QueryClientProvider client={queryClient}>
          {/* Below the 48px Studio header, so toasts never cover its actions. */}
          {/* Below both header bars, clear of the project's Publish button. */}
          <Toaster closeButton position='top-right' offset={{ top: 104 }} />
          <Outlet />
          {Devtools ? (
            <ClientOnly>
              <Suspense fallback={null}>
                <Devtools />
              </Suspense>
            </ClientOnly>
          ) : null}
        </QueryClientProvider>
        <Scripts />
      </body>
    </html>
  );
}
