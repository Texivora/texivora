import { Link, linkOptions, useLocation } from '@tanstack/react-router';
import type { ComponentProps } from 'react';
import { settingsLocation } from './location';

export function useSettingsLink() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const { base } = settingsLocation(pathname);

  function destination(path: string) {
    const project = /^\/projects\/([^/]+)$/.exec(base);
    const workspace = /^\/workspaces\/([^/]+)$/.exec(base);

    if (project) {
      return linkOptions({
        to: '/projects/$projectId/settings/$',
        params: { projectId: project[1]!, _splat: path },
      });
    }

    if (workspace) {
      return linkOptions({
        to: '/workspaces/$workspaceId/settings/$',
        params: { workspaceId: workspace[1]!, _splat: path },
      });
    }

    if (base === '/workspaces') {
      return linkOptions({
        to: '/workspaces/settings/$',
        params: { _splat: path },
      });
    }

    if (base === '/projects') {
      return linkOptions({
        to: '/projects/settings/$',
        params: { _splat: path },
      });
    }

    return linkOptions({ to: '/settings/$', params: { _splat: path } });
  }

  return destination;
}

export function SettingsLink({
  path,
  ...props
}: Pick<
  ComponentProps<'a'>,
  'children' | 'className' | 'onClick' | 'aria-label' | 'aria-current'
> & { path: string; replace?: boolean }) {
  const destination = useSettingsLink();

  return <Link {...props} {...destination(path)} />;
}
