import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { BrandMark } from '@texivora/ui/components/brand-mark';
import { Button } from '@texivora/ui/components/button';
import { FolderOpen, Layers, Plus, Search } from 'lucide-react';
import { NewProjectLink } from './-components/projects/creation/link';
import { ApplicationIcon } from './-components/projects/icon';
import { useStudioTabs } from './-components/tabs/state';
import {
  applicationQueryOptions,
  workspaceQueryOptions,
} from './-utils/queries';

export const Route = createFileRoute('/_studio/')({ component: StudioHome });

export function StudioHome() {
  const tabs = useStudioTabs();
  const projects = useQuery(applicationQueryOptions());
  const workspaces = useQuery(workspaceQueryOptions());
  const recent = tabs.recent.flatMap((tab) => {
    const project = projects.data?.find(
      (project) => project.id === tab.projectId,
    );

    return project ? [{ project, href: tab.href }] : [];
  });

  return (
    <div className='flex min-h-full items-center justify-center p-6'>
      <div className='w-full max-w-2xl space-y-8 py-12'>
        <div className='flex items-center gap-3'>
          <BrandMark className='size-10' />
          <h1 className='text-2xl font-semibold tracking-tight'>
            Texivora Studio
          </h1>
        </div>
        <div className='grid gap-3 sm:grid-cols-2'>
          <Button
            variant='outline'
            className='h-24 cursor-pointer flex-col items-start gap-3 px-5'
            onClick={() => tabs.setCommandOpen(true)}
          >
            <FolderOpen />
            Open a project
          </Button>
          <Button
            variant='outline'
            className='h-24 cursor-pointer flex-col items-start gap-3 px-5'
            asChild
          >
            <NewProjectLink>
              <Plus />
              New project
            </NewProjectLink>
          </Button>
          <Button
            variant='outline'
            className='h-24 cursor-pointer flex-col items-start gap-3 px-5'
            onClick={() => tabs.setCommandOpen(true)}
          >
            <Layers />
            Select a workspace
          </Button>
          <Button
            variant='outline'
            className='h-24 cursor-pointer flex-col items-start gap-3 px-5'
            onClick={() => void tabs.navigate('/workspaces?editor=new')}
          >
            <Plus />
            New workspace
          </Button>
        </div>
        {recent.length > 0 && (
          <section className='space-y-3'>
            <h2 className='text-sm font-medium text-muted-foreground'>
              Recent projects
            </h2>
            <div className='space-y-1'>
              {recent.map(({ project, href }) => (
                <Button
                  key={project.id}
                  variant='ghost'
                  className='flex w-full cursor-pointer justify-start gap-3'
                  onClick={() => void tabs.navigate(href)}
                >
                  <ApplicationIcon
                    name={project.name}
                    url={project.icon.url}
                    monogramColor={project.icon.monogramColor}
                    className='size-5 text-[9px]'
                  />
                  <span>{project.name}</span>
                  <span className='ml-auto text-xs text-muted-foreground'>
                    {
                      workspaces.data?.find(
                        (workspace) => workspace.id === project.workspaceId,
                      )?.name
                    }
                  </span>
                </Button>
              ))}
            </div>
          </section>
        )}
        <Button
          variant='ghost'
          className='cursor-pointer text-muted-foreground'
          onClick={() => tabs.setCommandOpen(true)}
        >
          <Search />
          Search projects, workspaces and commands
        </Button>
      </div>
    </div>
  );
}
