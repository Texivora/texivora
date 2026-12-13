import { createFileRoute } from '@tanstack/react-router';
import { BrandMark } from '@texivora/ui/components/brand-mark';
import { Button } from '@texivora/ui/components/button';
import { FolderOpen, Layers, Plus, Search } from 'lucide-react';
import { NewProjectLink } from './-components/projects/creation/link';
import { useResourceLabel } from './-components/tabs/label';
import { useStudioTabs } from './-components/tabs/state';

export const Route = createFileRoute('/_studio/')({ component: StudioHome });

export function StudioHome() {
  const tabs = useStudioTabs();
  const recent = tabs.recent;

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
              Recent
            </h2>
            <div className='space-y-1'>
              {recent.map((href) => (
                <RecentItem
                  key={href}
                  href={href}
                  onOpen={() => void tabs.navigate(href)}
                />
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

function RecentItem({ href, onOpen }: { href: string; onOpen: () => void }) {
  const { name, context, icon } = useResourceLabel(href);

  return (
    <Button
      variant='ghost'
      className='flex w-full cursor-pointer justify-start gap-3'
      onClick={onOpen}
    >
      {icon}
      <span>{name}</span>
      <span className='ml-auto text-xs text-muted-foreground'>{context}</span>
    </Button>
  );
}
