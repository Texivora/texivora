import { useEffect, useState } from 'react';

/** The window width below which the editor stacks its inspector. */
const narrowWindow = '(width < 64rem)';
/** The pane width below which it does too, matching `pane-narrow`. */
const narrowPane = 42 * 16;

/**
 * Whether the page editor in `element` stacks its inspector under the
 * canvas, as the `pane-narrow` variant does: a narrow window, or a narrow
 * pane in split view.
 */
export function useNarrowPane(element: HTMLElement | null) {
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    if (!element) {
      return;
    }

    const media = window.matchMedia(narrowWindow);

    function measure() {
      setNarrow(
        media.matches || (element?.clientWidth ?? Infinity) < narrowPane,
      );
    }

    const observer = new ResizeObserver(measure);
    observer.observe(element);
    media.addEventListener('change', measure);
    measure();

    return () => {
      observer.disconnect();
      media.removeEventListener('change', measure);
    };
  }, [element]);

  return narrow;
}
