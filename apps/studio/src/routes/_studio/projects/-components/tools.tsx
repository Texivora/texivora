import { Link, useParams } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { History } from 'lucide-react';
import type { listProjects } from '../../../../server/functions';
import { ApplicationIcon } from '../../-components/projects/icon';
import { StudioLayersTarget } from '../../-components/shell/header';
import { projectSummary, projectTools, selectedWebApp } from '../-utils/parts';
import { PageNavigation } from './editor/navigation';

export function ProjectTools({
  project,
  canManage,
  preview = false,
}: {
  project: Awaited<ReturnType<typeof listProjects>>[number];
  canManage: boolean;
  preview?: boolean;
}) {
  // The open app's pages, or the Web app's outside the page editor.
  const { partId } = useParams({ strict: false });
  const web = selectedWebApp(project.parts, partId);
  const app = partId ?? web?.id;
  const pages = canManage && !!web;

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
      <p className='mb-4 text-xs font-medium text-muted-foreground'>
        {projectSummary(project.parts)}
      </p>
      {pages && app && (
        <PageNavigation
          key={`${project.id}/${app}`}
          projectId={project.id}
          partId={app}
          preview={preview}
        />
      )}
      {pages && web && !preview && (
        <Button
          variant='ghost'
          size='sm'
          className='mb-3 w-full justify-start'
          asChild
        >
          <Link
            to='/projects/$projectId/apps/$partId/releases'
            params={{ projectId: project.id, partId: web.id }}
            activeProps={{ className: 'bg-accent' }}
          >
            <History className='size-4' />
            Releases
          </Link>
        </Button>
      )}
      {pages && !preview && <StudioLayersTarget />}
      <div className='hidden sm:block'>
        {projectTools(project.parts)
          .filter((tool) => tool !== 'Pages')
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
