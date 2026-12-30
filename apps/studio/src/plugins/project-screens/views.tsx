import { useQuery } from '@tanstack/react-query';
import { allowsActions } from '@texivora/kernel';
import { defineViews } from '@texivora/plugin-sdk-react';
import type { AppProps } from '@texivora/sidebar-plugin';
import { SidebarItem } from '@texivora/sidebar-ui-plugin';
import { Badge } from '@texivora/ui/components/badge';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import { Columns2, SquareArrowOutUpRight } from 'lucide-react';
import { use } from 'react';
import { NewTabLink } from '../../routes/_studio/-components/tabs/new-tab-link';
import { useThemeProposals } from '../../routes/_studio/-utils/agent-drafts';
import { applicationQueryOptions } from '../../routes/_studio/-utils/queries';
import { ExplorerProjectContext } from '../../routes/_studio/projects/-components/explorer';
import { SplitLink } from '../../routes/_studio/projects/-components/split/split-link';
import { useSiteScreens } from '../../routes/_studio/projects/-hooks/site-screens';
import { domainsQueryOptions } from '../../routes/_studio/projects/-utils/domains';
import { openWebApps } from '../../routes/_studio/projects/-utils/parts';
import type { PaneResource } from '../../routes/_studio/projects/-utils/split';
import { projectScreens } from './index';

function ThemeItem(link: { href: string; isActive: boolean }) {
  const proposals = useThemeProposals(use(ExplorerProjectContext));

  return (
    <SidebarItem label='Theme' icon='palette' {...link}>
      {proposals.length > 0 && (
        <Badge variant='info' className='ml-auto'>
          To review
        </Badge>
      )}
    </SidebarItem>
  );
}

function SplitItem({
  projectId,
  pane,
}: {
  projectId: string;
  pane: PaneResource;
}) {
  return (
    <ContextMenuItem asChild className='cursor-pointer'>
      <SplitLink projectId={projectId} pane={pane}>
        <Columns2 />
        Open in split view
      </SplitLink>
    </ContextMenuItem>
  );
}

function ThemeMenu({ projectId }: { projectId: string }) {
  return <SplitItem projectId={projectId} pane={{ kind: 'theme' }} />;
}

/** The first screen of a site that someone can open, which leads to others. */
function useSiteScreen(projectId: string, appId: string) {
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find(({ id }) => id === projectId);
  const isSite =
    !!project && openWebApps(project.parts).some(({ id }) => id === appId);
  const actions = project?.actions ?? [];
  const canPublish = allowsActions(actions, 'workspace.publishSite');
  const [screen] = useSiteScreens(projectId);
  const domains = useQuery({
    ...domainsQueryOptions(projectId, appId),
    // Not every Studio can connect domains.
    enabled:
      isSite &&
      !canPublish &&
      allowsActions(actions, 'workspace.setSiteAddress'),
  });

  if (!isSite) {
    return undefined;
  }

  if (canPublish) {
    return { path: 'releases', label: 'Releases' };
  }

  if (domains.data?.available) {
    return { path: 'domains', label: 'Domains' };
  }

  if (allowsActions(actions, 'workspace.editRedirects')) {
    return { path: 'redirects', label: 'Redirects' };
  }

  return screen && { path: `site/${screen.key}`, label: screen.value.title };
}

/** Leads to the releases of a site, and to the screens beside them. */
function Releases({ projectId, appId, location }: AppProps) {
  const screen = useSiteScreen(projectId, appId);

  if (!screen) {
    return null;
  }

  const app = `/projects/${projectId}/apps/${appId}`;
  const href = `${app}/${screen.path}`;

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className='mb-2 flex'>
          <SidebarItem
            label={screen.label}
            icon='history'
            href={href}
            isActive={/^\/(releases|domains|redirects|site)\b/.test(
              location.startsWith(app) ? location.slice(app.length) : '',
            )}
          />
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem asChild className='cursor-pointer'>
          <NewTabLink href={href}>
            <SquareArrowOutUpRight />
            Open in new tab
          </NewTabLink>
        </ContextMenuItem>
        {screen.path === 'releases' && (
          <SplitItem
            projectId={projectId}
            pane={{ kind: 'releases', part: appId }}
          />
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}

export const views = defineViews(projectScreens, {
  themeItem: ThemeItem,
  themeMenu: ThemeMenu,
  releases: Releases,
});
