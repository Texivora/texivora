import { useQuery } from '@tanstack/react-query';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@texivora/ui/components/command';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@texivora/ui/components/dialog';
import { Folder, Layers, LayoutGrid } from 'lucide-react';
import { projectTypes } from '../../-utils/project-types';
import {
  applicationQueryOptions,
  workspaceQueryOptions,
} from '../../-utils/queries';
import { useStudioTabs } from './state';

export function TabPicker({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const projects = useQuery(applicationQueryOptions());
  const workspaces = useQuery(workspaceQueryOptions());
  const tabs = useStudioTabs();

  function openTab(href: string) {
    onOpenChange(false);
    void tabs.navigate(href);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='gap-0 overflow-hidden p-0'>
        <DialogTitle className='sr-only'>Open a Studio tab</DialogTitle>
        <DialogDescription className='sr-only'>
          Search authorized projects, workspaces and Studio pages.
        </DialogDescription>
        <Command>
          <CommandInput
            aria-label='Search Studio'
            placeholder='Search projects, workspaces and Studio…'
          />
          <CommandList>
            <CommandEmpty>No matching destinations.</CommandEmpty>
            <CommandGroup heading='Projects'>
              {projects.data?.map((project) => {
                const Icon = projectTypes[project.type].icon;
                const workspace = workspaces.data?.find(
                  (item) => item.id === project.workspaceId,
                );

                return (
                  <CommandItem
                    key={project.id}
                    value={`${project.id} ${project.name} ${workspace?.name ?? ''}`}
                    onSelect={() => openTab(`/projects/${project.id}`)}
                  >
                    <Icon />
                    <span>{project.name}</span>
                    <span className='ml-auto text-xs text-muted-foreground'>
                      {workspace?.name}
                    </span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
            <CommandGroup heading='Workspaces'>
              {workspaces.data?.map((workspace) => (
                <CommandItem
                  key={workspace.id}
                  value={`${workspace.id} ${workspace.name}`}
                  onSelect={() => openTab(`/workspaces/${workspace.id}`)}
                >
                  <Folder />
                  {workspace.name}
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandGroup heading='Studio'>
              <CommandItem onSelect={() => openTab('/projects')}>
                <LayoutGrid />
                All projects
              </CommandItem>
              <CommandItem onSelect={() => openTab('/workspaces')}>
                <Layers />
                Manage workspaces
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
