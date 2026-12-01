import type { ComponentType } from 'react';

import { useRouter } from '@tanstack/react-router';

export function createRouteStates(Page: ComponentType<{ pending?: boolean; failed?: boolean; onRetry?: () => void }>) {
  return {
    staleTime: 0,
    gcTime: 0,
    pendingComponent: function RoutePending() {
      return <Page pending />;
    },
    errorComponent: function RouteError() {
      const router = useRouter();

      return <Page failed onRetry={() => void router.invalidate()} />;
    },
  };
}
