import { Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import { Columns2, History, SquareArrowOutUpRight } from 'lucide-react';
import type { listProjects } from '../../../../../server/functions';
import { NewTabLink } from '../../../-components/tabs/new-tab-link';
import { ComponentNavigation } from '../editor/components/navigation';
import { PageNavigation } from '../editor/navigation';
import { SplitLink } from '../split/split-link';

type Project = Awaited<ReturnType<typeof listProjects>>[number];

export function AppResources({
  project,
  app,
  preview,
}: {
  project: Project;
  app: Project['parts'][number];
  preview: boolean;
}) {
  return (
    <>
      <PageNavigation
        key={`${project.id}/${app.id}`}
        projectId={project.id}
        partId={app.id}
        site={app.kind === 'web'}
        preview={preview}
      />
      {!preview && <ComponentNavigation appId={app.id} />}
      {app.kind === 'web' && !preview && (
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <Button
              variant='ghost'
              size='sm'
              className='mb-3 w-full justify-start'
              asChild
            >
              <Link
                to='/projects/$projectId/apps/$partId/releases'
                params={{ projectId: project.id, partId: app.id }}
                activeProps={{ className: 'bg-accent' }}
              >
                <History className='size-4' />
                Releases
              </Link>
            </Button>
          </ContextMenuTrigger>
          <ContextMenuContent>
            <ContextMenuItem asChild className='cursor-pointer'>
              <NewTabLink
                href={`/projects/${project.id}/apps/${app.id}/releases`}
              >
                <SquareArrowOutUpRight />
                Open in new tab
              </NewTabLink>
            </ContextMenuItem>
            <ContextMenuItem asChild className='cursor-pointer'>
              <SplitLink
                projectId={project.id}
                pane={{ kind: 'releases', part: app.id }}
              >
                <Columns2 />
                Open in split view
              </SplitLink>
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      )}
    </>
  );
}
