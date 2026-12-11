import { useLocation } from '@tanstack/react-router';
import { useIsMobile } from '@texivora/ui/hooks/use-mobile';

/** Whether the current page must replace Studio with the mobile notice. */
export function useMobileBuilder() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const isMobile = useIsMobile();

  return (
    isMobile &&
    /^\/projects\/[^/]+\/apps\/[^/]+\/pages\/[^/]+(?:\/|$)/.test(pathname)
  );
}
