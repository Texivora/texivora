import type { ComponentProps } from 'react';
import { useStudioTabs } from './state';

/**
 * A link that opens a Studio resource in a new Studio tab. It stays a real
 * link, so it can be copied or opened in a browser tab from the browser's
 * own menu. Use it inside a menu item with `asChild`.
 */
export function NewTabLink({
  href,
  onClick,
  ...props
}: ComponentProps<'a'> & { href: string }) {
  const tabs = useStudioTabs();

  return (
    <a
      href={href}
      onClick={(event) => {
        onClick?.(event);

        if (event.defaultPrevented) {
          return;
        }

        // Only the browser's navigation is stopped. A menu item skips
        // closing when the click itself is marked as prevented.
        event.nativeEvent.preventDefault();
        void tabs.openTab(href);
      }}
      {...props}
    />
  );
}
