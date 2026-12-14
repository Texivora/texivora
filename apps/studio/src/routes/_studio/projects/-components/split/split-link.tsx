import type { ComponentProps } from 'react';
import type { PaneResource } from '../../-utils/split';
import { useSplit } from './state';

/**
 * A link that opens a project resource in split view. It stays a real link,
 * so it can be copied or opened in a new tab. Use it inside a menu item with
 * `asChild`.
 */
export function SplitLink({
  projectId,
  pane,
  onClick,
  ...props
}: Omit<ComponentProps<'a'>, 'href'> & {
  projectId: string;
  pane: PaneResource;
}) {
  const split = useSplit(projectId);

  return (
    <a
      href={split.openHref(pane)}
      data-split-link=''
      onClick={(event) => {
        onClick?.(event);

        if (event.defaultPrevented || event.ctrlKey || event.metaKey) {
          return;
        }

        // Only the browser's navigation is stopped. A menu item skips
        // closing when the click itself is marked as prevented.
        event.nativeEvent.preventDefault();
        void split.open(pane);
      }}
      {...props}
    />
  );
}
