import { QueryClient } from '@tanstack/react-query';
import { createRouter } from '@tanstack/react-router';
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query';
import { startingPoint } from '@texivora/kernel';
import { z } from 'zod';
import { createProjectCreation } from './routes/_studio/-components/projects/creation/instance';
import { rewriteSettingsUrl } from './routes/_studio/-settings/location';
import { routeTree } from './routeTree.gen';

export function getRouter() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 0, retry: false } },
  });

  const projectCreation = createProjectCreation();
  const router = createRouter({
    routeTree,
    context: { queryClient, projectCreation },
    scrollRestoration: true,
    rewrite: { input: rewriteSettingsUrl },
    // Pointing at a link loads its screen, so a click finds it ready. Loaders
    // keep their data in the query cache, so running again costs nothing.
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    defaultPendingMs: 150,
    defaultPendingMinMs: 150,
  });
  router.subscribe('onBeforeNavigate', ({ fromLocation, toLocation }) => {
    const creationSearch = z
      .object({
        createProject: z.literal(true).optional().catch(undefined),
        panel: z.literal('create-project').optional().catch(undefined),
        start: startingPoint.optional().catch(undefined),
      })
      .refine(
        (value) => value.createProject || value.panel === 'create-project',
      );
    const previous = creationSearch.safeParse(fromLocation?.search);
    const next = creationSearch.safeParse(toLocation.search);
    const staysInCreation =
      fromLocation?.pathname === toLocation.pathname &&
      previous.success &&
      next.success;

    if (previous.success && !staysInCreation) {
      projectCreation.reset();
    }

    if (next.success) {
      projectCreation.form.stepSchema.value.step1.update({
        fields: ['fields.start.defaultValue'],
        updater: next.data.start ?? '',
      });
    }
  });
  setupRouterSsrQueryIntegration({
    router,
    queryClient,
    wrapQueryClient: false,
  });

  return router;
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
