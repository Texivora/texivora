import type { PageDocument } from '@texivora/kernel';
import { useEffect, useState } from 'react';

function bottomOf(element: HTMLElement) {
  return element.offsetTop + element.offsetHeight;
}

/**
 * Whether an element on the canvas has room below it in its container, which
 * is what it moves through while it stays in view.
 */
export function useStickyRoom(
  id: string,
  page: PageDocument,
  enabled: boolean,
) {
  const [hasRoom, setHasRoom] = useState(true);

  // `page` starts it again, since reordering resizes nothing.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above.
  useEffect(() => {
    const element = document.querySelector<HTMLElement>(
      `[data-element-id="${CSS.escape(id)}"]`,
    );
    const container = element?.parentElement?.closest<HTMLElement>(
      '[data-node-children]',
    );

    if (!enabled || !element || !container) {
      return;
    }

    const observer = new ResizeObserver(() => {
      const padding = Number.parseFloat(
        getComputedStyle(container).paddingBottom,
      );
      // Not its scroll height, which counts the selection's handles too.
      const end = Math.max(
        container.clientHeight - padding,
        ...[
          ...container.querySelectorAll<HTMLElement>(
            ':scope > [data-element-id]',
          ),
        ].map(bottomOf),
      );

      setHasRoom(end - bottomOf(element) >= 1);
    });
    observer.observe(element);
    observer.observe(container);

    return () => observer.disconnect();
  }, [id, page, enabled]);

  return hasRoom;
}
