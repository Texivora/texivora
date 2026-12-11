import { Link } from '@tanstack/react-router';
import { supportsPages } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { History } from 'lucide-react';
import type { listProjects } from '../../../../server/functions';
import { ApplicationIcon } from '../../-components/projects/icon';
import { StudioLayersTarget } from '../../-components/shell/header';
import { projectTypes } from '../../-utils/project-types';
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
        {projectTypes[project.type].label}
      </p>
      {canManage && supportsPages(project.type) && (
        <PageNavigation
          key={project.id}
          projectId={project.id}
          preview={preview}
        />
      )}
      {canManage && supportsPages(project.type) && !preview && (
        <Button
          variant='ghost'
          size='sm'
          className='mb-3 w-full justify-start'
          asChild
        >
          <Link
            to='/projects/$projectId/releases'
            params={{ projectId: project.id }}
            activeProps={{ className: 'bg-accent' }}
          >
            <History className='size-4' />
            Releases
          </Link>
        </Button>
      )}
      {canManage && supportsPages(project.type) && !preview && (
        <StudioLayersTarget />
      )}
      <div className='hidden sm:block'>
        {projectTypes[project.type].tools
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
