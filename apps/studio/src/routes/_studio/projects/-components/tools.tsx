import { getRouteApi, useLocation, useNavigate } from '@tanstack/react-router';
import { allowsActions, draftActions, isAppPart } from '@texivora/kernel';
import { componentsOf } from '@texivora/plugin-sdk-react';
import { sidebar } from '@texivora/sidebar-plugin';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarItem,
  SidebarSearch,
  SidebarTitle,
} from '@texivora/sidebar-ui-plugin';
import { useIsPluginOn } from '../../../../lib/plugins-off';
import type { listProjects } from '../../../../server/functions';
import { ApplicationIcon } from '../../-components/projects/icon';
import { DraftInbox } from './drafts/inbox';
import { ExplorerProjectContext, ExplorerSearchContext } from './explorer';
import { AppResources } from './parts/app-resources';
import { PartTree } from './parts/tree';

const studioRoute = getRouteApi('/_studio');
const Groups = componentsOf(sidebar);

export function ProjectTools({
  project,
  preview = false,
}: {
  project: Awaited<ReturnType<typeof listProjects>>[number];
  preview?: boolean;
}) {
  // Designers work on pages; only owners change the project's parts.
  const canEditPages = allowsActions(project.actions, 'editor.editPages');
  const canManage = allowsActions(project.actions, 'workspace.manageProject');
  const hasEntries = useIsPluginOn(sidebar);
  const { explorer } = studioRoute.useSearch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const query = explorer?.[project.id] ?? '';
  const place = {
    projectId: project.id,
    location: pathname,
    search: query.trim(),
  };

  return (
    <ExplorerProjectContext value={project.id}>
      <ExplorerSearchContext value={query}>
        <Sidebar>
          <SidebarHeader>
            <ApplicationIcon
              name={project.name}
              url={project.icon.url}
              monogramColor={project.icon.monogramColor}
              className='size-7'
            />
            <SidebarTitle content={project.name} />
          </SidebarHeader>
          <SidebarSearch
            label='Search project explorer'
            placeholder='Search this sidebar…'
            value={query}
            onChange={(value) => {
              void navigate({
                to: '.',
                search: (previous) => {
                  const entries = { ...previous.explorer };

                  if (value) {
                    entries[project.id] = value;
                  } else {
                    delete entries[project.id];
                  }

                  return {
                    ...previous,
                    explorer: Object.keys(entries).length ? entries : undefined,
                  };
                },
              });
            }}
          />
          {allowsActions(project.actions, draftActions) && !preview && (
            <DraftInbox projectId={project.id} />
          )}
          <SidebarContent>
            <PartTree
              project={project}
              open={canEditPages}
              manage={canManage && !preview}
            >
              {(part) => (
                <>
                  {hasEntries && part.kind === 'backend' && (
                    <Groups.backendGroups {...place} backendId={part.id} />
                  )}
                  {hasEntries && isAppPart(part.kind) && (
                    <Groups.appEntries {...place} appId={part.id} />
                  )}
                  {canEditPages && isAppPart(part.kind) && (
                    <AppResources
                      project={project}
                      app={part}
                      preview={preview}
                    />
                  )}
                </>
              )}
            </PartTree>
            {hasEntries && <Groups.projectGroups {...place} />}
          </SidebarContent>
          {canManage && !preview && (
            <SidebarFooter>
              <SidebarItem
                label='Add to project'
                icon='plus'
                onPress={() =>
                  void navigate({
                    to: '.',
                    search: (previous) => ({ ...previous, panel: 'add-part' }),
                  })
                }
              />
            </SidebarFooter>
          )}
        </Sidebar>
      </ExplorerSearchContext>
    </ExplorerProjectContext>
  );
}
