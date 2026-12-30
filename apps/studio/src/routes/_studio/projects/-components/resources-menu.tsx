import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { allowsActions } from '@texivora/kernel';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import {
  Columns2,
  History,
  ImageIcon,
  MoreHorizontal,
  Palette,
  Puzzle,
  SquareArrowOutUpRight,
} from 'lucide-react';
import { type ComponentProps, useState } from 'react';
import type { listProjects } from '../../../../server/functions';
import { NewTabLink } from '../../-components/tabs/new-tab-link';
import { useThemeProposals } from '../../-utils/agent-drafts';
import { useSiteScreens } from '../-hooks/site-screens';
import { domainsQueryOptions } from '../-utils/domains';
import { openWebApps } from '../-utils/parts';
import type { PaneResource } from '../-utils/split';
import { SplitLink } from './split/split-link';

type Project = Awaited<ReturnType<typeof listProjects>>[number];

/** The first screen of a site that someone can open, which leads to others. */
function useSiteScreen({ id, actions, parts }: Project) {
  const [app] = openWebApps(parts);
  const canPublish = allowsActions(actions, 'workspace.publishSite');
  const [screen] = useSiteScreens(id);
  const domains = useQuery({
    ...domainsQueryOptions(id, app?.id ?? ''),
    // Not every Studio can connect domains.
    enabled:
      !!app &&
      !canPublish &&
      allowsActions(actions, 'workspace.setSiteAddress'),
  });

  if (canPublish) {
    return { kind: 'releases', label: 'Releases', screen: '' } as const;
  }

  if (domains.data?.available) {
    return { kind: 'domains', label: 'Domains', screen: '' } as const;
  }

  if (allowsActions(actions, 'workspace.editRedirects')) {
    return { kind: 'redirects', label: 'Redirects', screen: '' } as const;
  }

  return (
    screen &&
    ({
      kind: 'site/$screen',
      label: screen.value.title,
      screen: screen.key,
    } as const)
  );
}

/** What belongs to the whole project, and the releases of its Web apps. */
export function ResourcesMenu({ project }: { project: Project }) {
  const site = useSiteScreen(project);
  const apps = site ? openWebApps(project.parts) : [];
  const { partId } = useParams({ strict: false });
  const proposals = useThemeProposals(project.id);
  const [open, setOpen] = useState(false);

  // An item's own menu is a menu apart, so choosing there leaves this one open.
  function close() {
    setOpen(false);
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          size='icon-xs'
          aria-label='Project resources'
          className='relative ml-auto shrink-0 text-muted-foreground'
        >
          <MoreHorizontal />
          {proposals.length > 0 && (
            <span className='absolute top-0 right-0 size-2 rounded-full bg-info' />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='min-w-48'>
        <DropdownMenuGroup>
          <DropdownMenuLabel>Resources</DropdownMenuLabel>
          <ContextMenu>
            <ContextMenuTrigger asChild>
              <DropdownMenuItem asChild className='cursor-pointer'>
                <Link
                  to='/projects/$projectId/theme'
                  params={{ projectId: project.id }}
                  activeProps={{ className: 'bg-accent' }}
                >
                  <Palette />
                  Theme
                  {proposals.length > 0 && (
                    <Badge variant='info' className='ml-auto'>
                      To review
                    </Badge>
                  )}
                </Link>
              </DropdownMenuItem>
            </ContextMenuTrigger>
            <ContextMenuContent>
              <NewTabItem
                href={`/projects/${project.id}/theme`}
                onSelect={close}
              />
              <SplitItem
                projectId={project.id}
                pane={{ kind: 'theme' }}
                onSelect={close}
              />
            </ContextMenuContent>
          </ContextMenu>
          <ContextMenu>
            <ContextMenuTrigger asChild>
              <DropdownMenuItem asChild className='cursor-pointer'>
                <Link
                  to='/projects/$projectId/assets'
                  params={{ projectId: project.id }}
                  activeProps={{ className: 'bg-accent' }}
                >
                  <ImageIcon />
                  Assets
                </Link>
              </DropdownMenuItem>
            </ContextMenuTrigger>
            <ContextMenuContent>
              <NewTabItem
                href={`/projects/${project.id}/assets`}
                onSelect={close}
              />
            </ContextMenuContent>
          </ContextMenu>
          <ContextMenu>
            <ContextMenuTrigger asChild>
              <DropdownMenuItem asChild className='cursor-pointer'>
                <Link
                  to='/projects/$projectId/plugins'
                  params={{ projectId: project.id }}
                  activeProps={{ className: 'bg-accent' }}
                >
                  <Puzzle />
                  Plugins
                </Link>
              </DropdownMenuItem>
            </ContextMenuTrigger>
            <ContextMenuContent>
              <NewTabItem
                href={`/projects/${project.id}/plugins`}
                onSelect={close}
              />
            </ContextMenuContent>
          </ContextMenu>
        </DropdownMenuGroup>
        {site && apps.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {apps.length > 1 && (
                <DropdownMenuLabel>{site.label}</DropdownMenuLabel>
              )}
              {apps.map((app) => (
                <ContextMenu key={app.id}>
                  <ContextMenuTrigger asChild>
                    <DropdownMenuItem asChild className='cursor-pointer'>
                      <Link
                        to={`/projects/$projectId/apps/$partId/${site.kind}`}
                        params={{
                          projectId: project.id,
                          partId: app.id,
                          screen: site.screen,
                        }}
                        activeProps={{ className: 'bg-accent' }}
                      >
                        <History />
                        <span className='truncate'>
                          {apps.length > 1 ? app.name : site.label}
                        </span>
                        {apps.length > 1 && app.id === partId && (
                          <Badge variant='secondary' className='ml-auto'>
                            Current
                          </Badge>
                        )}
                      </Link>
                    </DropdownMenuItem>
                  </ContextMenuTrigger>
                  <ContextMenuContent>
                    <NewTabItem
                      href={`/projects/${project.id}/apps/${app.id}/${site.kind.replace('$screen', site.screen)}`}
                      onSelect={close}
                    />
                    {site.kind === 'releases' && (
                      <SplitItem
                        projectId={project.id}
                        pane={{ kind: site.kind, part: app.id }}
                        onSelect={close}
                      />
                    )}
                  </ContextMenuContent>
                </ContextMenu>
              ))}
            </DropdownMenuGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function NewTabItem({
  href,
  ...props
}: ComponentProps<typeof ContextMenuItem> & { href: string }) {
  return (
    <ContextMenuItem asChild className='cursor-pointer' {...props}>
      <NewTabLink href={href}>
        <SquareArrowOutUpRight />
        Open in new tab
      </NewTabLink>
    </ContextMenuItem>
  );
}

function SplitItem({
  projectId,
  pane,
  ...props
}: ComponentProps<typeof ContextMenuItem> & {
  projectId: string;
  pane: PaneResource;
}) {
  return (
    <ContextMenuItem asChild className='cursor-pointer' {...props}>
      <SplitLink projectId={projectId} pane={pane}>
        <Columns2 />
        Open in split view
      </SplitLink>
    </ContextMenuItem>
  );
}
