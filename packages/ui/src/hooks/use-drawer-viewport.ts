import { useLayoutEffect, useState } from 'react';

/** Use the visible viewport, including Safari's keyboard and viewport panning. */
export function useDrawerViewport() {
  const [viewport, setViewport] = useState<{
    height: number;
    bottom: number;
  }>();

  useLayoutEffect(() => {
    const visualViewport = window.visualViewport;

    if (!visualViewport) {
      return;
    }

    function updateViewport() {
      if (!visualViewport) {
        return;
      }

      setViewport({
        height: Math.max(0, visualViewport.height - 16),
        bottom: Math.max(
          0,
          window.innerHeight - visualViewport.height - visualViewport.offsetTop,
        ),
      });
    }

    updateViewport();
    visualViewport.addEventListener('resize', updateViewport);
    visualViewport.addEventListener('scroll', updateViewport);

    return () => {
      visualViewport.removeEventListener('resize', updateViewport);
      visualViewport.removeEventListener('scroll', updateViewport);
    };
  }, []);

  useLayoutEffect(() => {
    if (!viewport) {
      return;
    }

    const focused = document.activeElement;

    if (
      !(focused instanceof HTMLElement) ||
      !focused.closest('[data-slot="drawer-content"]')
    ) {
      return;
    }

    let parent = focused.parentElement;

    while (parent && !parent.matches('[data-slot="drawer-content"]')) {
      if (
        parent.scrollHeight > parent.clientHeight &&
        /(auto|scroll)/.test(getComputedStyle(parent).overflowY)
      ) {
        const rect = focused.getBoundingClientRect();
        const bounds = parent.getBoundingClientRect();

        if (rect.bottom > bounds.bottom) {
          parent.scrollTop += rect.bottom - bounds.bottom + 8;
        } else if (rect.top < bounds.top) {
          parent.scrollTop -= bounds.top - rect.top + 8;
        }

        break;
      }

      parent = parent.parentElement;
    }
  }, [viewport]);

  return viewport;
}
