import { Link } from '@tanstack/react-router';
import type { ComponentProps } from 'react';
import { settingsMask } from './mask';

export function useSettingsLink() {
  function destination(path: string, fromWorkspace?: string) {
    return {
      to: '.',
      resetScroll: false,
      search: (previous: { settings?: string | undefined }) => ({
        ...previous,
        settings: path || 'index',
        fromWorkspace,
        settingsQuery: undefined,
        workspace: undefined,
        icon: undefined,
        confirmType: undefined,
      }),
      mask: settingsMask(path, { fromWorkspace }),
    } as const;
  }

  return destination;
}

export function SettingsLink({
  path,
  fromWorkspace,
  ...props
}: Pick<
  ComponentProps<'a'>,
  'children' | 'className' | 'onClick' | 'aria-label' | 'aria-current'
> & { path: string; fromWorkspace?: string; replace?: boolean }) {
  const destination = useSettingsLink();

  return <Link {...destination(path, fromWorkspace)} {...props} />;
}
