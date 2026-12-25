import { useRouter } from '@tanstack/react-router';
import { useIsMobile } from '@texivora/ui/hooks/use-mobile';
import { useEffect } from 'react';

/**
 * Downloads the editor's code once Studio is idle, so the first project opens
 * without waiting for it. Phones cannot edit, so they skip it.
 */
export function useEditorCode() {
  const router = useRouter();
  const isMobile = useIsMobile();

  useEffect(() => {
    if (isMobile) {
      return;
    }

    function load() {
      const routes = router.routesById;

      for (const route of [
        routes['/_studio/projects/$projectId'],
        routes['/_studio/projects/$projectId/apps/$partId/'],
        routes['/_studio/projects/$projectId/apps/$partId/pages/$pageId'],
      ]) {
        // Opening a project tries again and reports a failure.
        router.loadRouteChunk(route)?.catch(() => undefined);
      }
    }

    // Safari has no idle callback.
    if (!window.requestIdleCallback) {
      const timer = setTimeout(load, 500);

      return () => clearTimeout(timer);
    }

    const idle = window.requestIdleCallback(load, { timeout: 2000 });

    return () => window.cancelIdleCallback(idle);
  }, [router, isMobile]);
}
