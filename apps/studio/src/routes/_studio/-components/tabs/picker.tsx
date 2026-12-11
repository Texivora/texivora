import { useHotkey } from '@tanstack/react-hotkeys';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useRouteContext } from '@tanstack/react-router';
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
import {
  FilePlus,
  Folder,
  Layers,
  LayoutGrid,
  Plus,
  Settings2,
} from 'lucide-react';
import { setProjectSidebar } from '../../-hooks/project-sidebar';
import { useWorkspace } from '../../-hooks/workspace';
import { useSettingsLink } from '../../-settings/link';
import { hasOpenDialog, studioKeys } from '../../-utils/keybindings';
import { projectTypes } from '../../-utils/project-types';
import {
  applicationQueryOptions,
  workspaceQueryOptions,
} from '../../-utils/queries';
import { webApp } from '../../projects/-utils/parts';
import { useStudioTabs } from './state';

export function StudioCommand() {
  const projects = useQuery(applicationQueryOptions());
  const workspaces = useQuery(workspaceQueryOptions());
  const tabs = useStudioTabs();
  const navigate = useNavigate();
  const destination = useSettingsLink();
  const { applicationId, selectedId } = useWorkspace();
  const { projectCreation } = useRouteContext({ from: '/_studio' });
  // Owned projects with a Web app, which new pages are added to.
  const ownedProjects =
    projects.data?.flatMap((project) => {
      const web = webApp(project.parts);

      return web &&
        workspaces.data?.some(
          (workspace) => workspace.id === project.workspaceId,
        )
        ? [{ ...project, web }]
        : [];
    }) ?? [];

  useHotkey(studioKeys.search, () => tabs.setCommandOpen(!tabs.commandOpen), {
    ignoreInputs: false,
    preventDefault: true,
  });
  useHotkey(
    studioKeys.settings,
    () => {
      if (!hasOpenDialog()) {
        void navigate(
          destination(
            applicationId
              ? `applications/${applicationId}`
              : selectedId
                ? `workspaces/${selectedId}`
                : 'appearance',
          ),
        );
      }
    },
    { ignoreInputs: false, preventDefault: true },
  );

  function openTab(href: string) {
    tabs.setCommandOpen(false);
    void tabs.navigate(href);
  }

  return (
    <Dialog open={tabs.commandOpen} onOpenChange={tabs.setCommandOpen}>
      <DialogContent className='gap-0 overflow-hidden p-0'>
        <DialogTitle className='sr-only'>Search Studio</DialogTitle>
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
            <CommandGroup heading='Create'>
              <CommandItem
                onSelect={() => {
                  tabs.setCommandOpen(false);
                  projectCreation.start(selectedId);
                  void navigate({
                    to: '.',
                    search: (previous) => ({
                      ...previous,
                      createProject: true,
                      type: undefined,
                      creationStep: undefined,
                      panel: undefined,
                    }),
                  });
                }}
              >
                <Plus />
                New project
              </CommandItem>
              <CommandItem onSelect={() => openTab('/workspaces?editor=new')}>
                <Plus />
                New workspace
              </CommandItem>
              {ownedProjects.map((project) => (
                <CommandItem
                  key={project.id}
                  value={`New page in ${project.name}`}
                  onSelect={() => {
                    tabs.setCommandOpen(false);
                    setProjectSidebar(project.id, true);

                    if (applicationId === project.id) {
                      void navigate({
                        to: '.',
                        search: (previous) => ({
                          ...previous,
                          panel: 'new-page',
                        }),
                      });
                    } else {
                      openTab(
                        `/projects/${project.id}/apps/${project.web.id}/pages/${project.web.id}?panel=new-page`,
                      );
                    }
                  }}
                >
                  <FilePlus />
                  New page in {project.name}
                </CommandItem>
              ))}
            </CommandGroup>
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
              <CommandItem
                onSelect={() => {
                  tabs.setCommandOpen(false);
                  void navigate(destination('keybindings'));
                }}
              >
                <Settings2 />
                Keyboard shortcuts
              </CommandItem>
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
