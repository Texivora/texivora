import { useEffect, useReducer } from 'react';

/** Renders again when the page scrolls or changes size, so measured boxes stay in place. */
export function useLayoutChanges(enabled: boolean) {
  const [, update] = useReducer((count: number) => count + 1, 0);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    window.addEventListener('resize', update);
    // Capture also sees scrolling inside the settings pages.
    window.addEventListener('scroll', update, true);
    const observer = new ResizeObserver(update);
    observer.observe(document.body);

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
      observer.disconnect();
    };
  }, [enabled]);
}
