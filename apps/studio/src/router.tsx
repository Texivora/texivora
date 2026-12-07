import { QueryClient } from '@tanstack/react-query';
import { createRouter } from '@tanstack/react-router';
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query';
import { projectType } from '@texivora/kernel';
import { z } from 'zod';
import { createProjectCreation } from './routes/_studio/-components/projects/creation/instance';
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
    defaultPreloadStaleTime: 0,
    defaultPendingMs: 150,
    defaultPendingMinMs: 150,
  });
  router.subscribe('onBeforeNavigate', ({ fromLocation, toLocation }) => {
    const creationSearch = z.object({
      panel: z.literal('create-project'),
      type: projectType.optional().catch(undefined),
    });
    const next = creationSearch.safeParse(toLocation.search);
    const staysInCreation =
      fromLocation?.pathname === toLocation.pathname &&
      creationSearch.safeParse(fromLocation?.search).success &&
      next.success;

    if (!staysInCreation) {
      projectCreation.reset();
    }

    if (next.success) {
      projectCreation.form.stepSchema.value.step1.update({
        fields: ['fields.type.defaultValue'],
        updater: next.data.type ?? '',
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
