import { Link, useParams } from '@tanstack/react-router';
import { roleAllows } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import {
  Columns2,
  History,
  ImageIcon,
  Palette,
  Plus,
  SquareArrowOutUpRight,
  Table2,
} from 'lucide-react';
import type { listProjects } from '../../../../server/functions';
import { ApplicationIcon } from '../../-components/projects/icon';
import { StudioLayersTarget } from '../../-components/shell/header';
import { NewTabLink } from '../../-components/tabs/new-tab-link';
import {
  backendPart,
  projectTools,
  selectedApp,
  showsParts,
} from '../-utils/parts';
import { PageNavigation } from './editor/navigation';
import { PartTree } from './parts/tree';
import { SplitLink } from './split/split-link';

export function ProjectTools({
  project,
  preview = false,
}: {
  project: Awaited<ReturnType<typeof listProjects>>[number];
  preview?: boolean;
}) {
  // Designers work on pages; only owners change the project's parts.
  const canDesign = roleAllows(project.role, 'design');
  const canManage = roleAllows(project.role, 'manage');
  // The open app's pages, or the first app's outside the page editor.
  const { partId } = useParams({ strict: false });
  const app = selectedApp(project.parts, partId);
  const pages = canDesign && app && (
    <>
      <PageNavigation
        key={`${project.id}/${app.id}`}
        projectId={project.id}
        partId={app.id}
        preview={preview}
      />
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

  return (
    <>
      <div className='mb-4 flex h-10 items-center gap-2'>
        <ApplicationIcon
          name={project.name}
          url={project.icon.url}
          monogramColor={project.icon.monogramColor}
          className='size-7'
        />
        <h1 className='min-w-0 truncate text-sm font-semibold'>
          {project.name}
        </h1>
      </div>
      {showsParts(project.parts) ? (
        <PartTree
          project={project}
          selectedId={app?.id}
          open={canDesign}
          manage={canManage && !preview}
        >
          {pages}
        </PartTree>
      ) : (
        pages
      )}
      {!preview && (
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <Button
              variant='ghost'
              size='sm'
              className='mb-3 w-full justify-start'
              asChild
            >
              <Link
                to='/projects/$projectId/theme'
                params={{ projectId: project.id }}
                activeProps={{ className: 'bg-accent' }}
              >
                <Palette className='size-4' />
                Theme
              </Link>
            </Button>
          </ContextMenuTrigger>
          <ContextMenuContent>
            <ContextMenuItem asChild className='cursor-pointer'>
              <NewTabLink href={`/projects/${project.id}/theme`}>
                <SquareArrowOutUpRight />
                Open in new tab
              </NewTabLink>
            </ContextMenuItem>
            <ContextMenuItem asChild className='cursor-pointer'>
              <SplitLink projectId={project.id} pane={{ kind: 'theme' }}>
                <Columns2 />
                Open in split view
              </SplitLink>
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      )}
      {!preview && (
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <Button
              variant='ghost'
              size='sm'
              className='mb-3 w-full justify-start'
              asChild
            >
              <Link
                to='/projects/$projectId/assets'
                params={{ projectId: project.id }}
                activeProps={{ className: 'bg-accent' }}
              >
                <ImageIcon className='size-4' />
                Assets
              </Link>
            </Button>
          </ContextMenuTrigger>
          <ContextMenuContent>
            <ContextMenuItem asChild className='cursor-pointer'>
              <NewTabLink href={`/projects/${project.id}/assets`}>
                <SquareArrowOutUpRight />
                Open in new tab
              </NewTabLink>
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      )}
      {backendPart(project.parts) && !preview && (
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <Button
              variant='ghost'
              size='sm'
              className='mb-3 w-full justify-start'
              asChild
            >
              <Link
                to='/projects/$projectId/data'
                params={{ projectId: project.id }}
                activeProps={{ className: 'bg-accent' }}
              >
                <Table2 className='size-4' />
                Data
              </Link>
            </Button>
          </ContextMenuTrigger>
          <ContextMenuContent>
            <ContextMenuItem asChild className='cursor-pointer'>
              <NewTabLink href={`/projects/${project.id}/data`}>
                <SquareArrowOutUpRight />
                Open in new tab
              </NewTabLink>
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      )}
      {canManage && !preview && (
        <Button
          variant='ghost'
          size='sm'
          className='mb-3 w-full justify-start text-muted-foreground'
          asChild
        >
          <Link
            to='.'
            search={(previous) => ({ ...previous, panel: 'add-part' })}
          >
            <Plus className='size-4' />
            Add to project
          </Link>
        </Button>
      )}
      {canDesign && app && !preview && <StudioLayersTarget />}
      <div className='hidden sm:block'>
        {projectTools(project.parts)
          // Pages, assets and data have their own links above.
          .filter((tool) => !['Pages', 'Assets', 'Data'].includes(tool))
          .map((tool) => (
            <div
              key={tool}
              className='mb-3 flex items-center justify-between text-sm text-muted-foreground'
            >
              <span>{tool}</span>
              <span className='text-[10px]'>Planned</span>
            </div>
          ))}
      </div>
    </>
  );
}
