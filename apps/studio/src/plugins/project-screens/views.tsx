import { useQuery } from '@tanstack/react-query';
import { allowsActions } from '@texivora/kernel';
import { defineViews } from '@texivora/plugin-sdk-react';
import type { AppProps } from '@texivora/sidebar-plugin';
import { SidebarItem } from '@texivora/sidebar-ui-plugin';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import { SquareArrowOutUpRight } from 'lucide-react';
import { type ComponentProps, type ReactNode, useEffect } from 'react';
import { loadViews } from '../../lib/plugins';
import { NewTabLink } from '../../routes/_studio/-components/tabs/new-tab-link';
import { applicationQueryOptions } from '../../routes/_studio/-utils/queries';
import { SplitItem } from '../../routes/_studio/projects/-components/split/split-item';
import { useSiteScreens } from '../../routes/_studio/projects/-hooks/site-screens';
import { domainsQueryOptions } from '../../routes/_studio/projects/-utils/domains';
import { openWebApps } from '../../routes/_studio/projects/-utils/parts';
import { projectScreens } from './index';

/** What someone can do with the site of an app, which not every app has. */
function useSiteActions({ projectId, appId }: AppProps) {
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find(({ id }) => id === projectId);

  return project && openWebApps(project.parts).some(({ id }) => id === appId)
    ? project.actions
    : [];
}

/** Leads to one screen of a site. */
function SiteLink({
  site: { projectId, appId, location },
  path,
  more,
  ...item
}: {
  site: AppProps;
  path: string;
  /** What else its menu has. */
  more?: ReactNode;
} & Pick<ComponentProps<typeof SidebarItem>, 'label' | 'icon'>) {
  const href = `/projects/${projectId}/apps/${appId}/${path}`;

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className='flex'>
          <SidebarItem href={href} isActive={location === href} {...item} />
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem asChild className='cursor-pointer'>
          <NewTabLink href={href}>
            <SquareArrowOutUpRight />
            Open in new tab
          </NewTabLink>
        </ContextMenuItem>
        {more}
      </ContextMenuContent>
    </ContextMenu>
  );
}

function Releases(site: AppProps) {
  return (
    allowsActions(useSiteActions(site), 'workspace.publishSite') && (
      <SiteLink
        site={site}
        path='releases'
        label='Releases'
        icon='history'
        more={
          <SplitItem
            projectId={site.projectId}
            pane={{ kind: 'releases', part: site.appId }}
          />
        }
      />
    )
  );
}

function Domains(site: AppProps) {
  const isAllowed = allowsActions(
    useSiteActions(site),
    'workspace.setSiteAddress',
  );
  const domains = useQuery({
    ...domainsQueryOptions(site.projectId, site.appId),
    enabled: isAllowed,
  });

  // Not every Studio can connect domains. Until that is known, it keeps its
  // place and leads nowhere.
  if (isAllowed && domains.isPending) {
    return <SidebarItem label='Domains' icon='globe' isDisabled />;
  }

  return (
    isAllowed &&
    domains.data?.available && (
      <SiteLink site={site} path='domains' label='Domains' icon='globe' />
    )
  );
}

function Redirects(site: AppProps) {
  return (
    allowsActions(useSiteActions(site), 'workspace.editRedirects') && (
      <SiteLink
        site={site}
        path='redirects'
        label='Redirects'
        icon='redirect'
      />
    )
  );
}

function SiteScreens(site: AppProps) {
  const isSite = useSiteActions(site).length > 0;
  const screens = useSiteScreens(site.projectId);

  // Opening one then shows how the plugin itself loads, and nothing before it.
  useEffect(() => {
    for (const { plugin } of screens) {
      void loadViews(plugin);
    }
  }, [screens]);

  return (
    isSite &&
    screens.map(({ id, key, value: { title, icon } }) => (
      <SiteLink
        key={id}
        site={site}
        path={`site/${key}`}
        label={title}
        icon={icon}
      />
    ))
  );
}

export const views = defineViews(projectScreens, {
  releases: Releases,
  domains: Domains,
  redirects: Redirects,
  siteScreens: SiteScreens,
});
