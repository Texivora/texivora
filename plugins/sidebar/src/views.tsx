import {
  defineViews,
  PluginView,
  useContributions,
} from '@texivora/plugin-sdk-react';
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupHeader,
  SidebarGroupTrigger,
} from '@texivora/sidebar-ui-plugin';
import { Entries } from './entries';
import {
  type AppProps,
  type BackendProps,
  type PlaceProps,
  sidebar,
} from './index';
import { useFolded } from './kept';

function foundIn<
  Listed extends { value: { label: string; keywords?: string[] | undefined } },
>(entries: readonly Listed[], search: string) {
  return entries.filter(({ value: { label, keywords = [] } }) =>
    [label, ...keywords].some((name) =>
      name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
    ),
  );
}

function ProjectGroups({ search, ...place }: PlaceProps & { search: string }) {
  const entries = foundIn(useContributions(sidebar, 'project'), search);
  const [isFolded, toggle] = useFolded('project');
  const isSearch = search !== '';
  const isShown = !isFolded || isSearch;

  return (
    entries.length > 0 && (
      <SidebarGroup>
        <SidebarGroupHeader>
          <SidebarGroupTrigger
            label='Project'
            isOpen={isShown}
            onToggle={toggle}
          />
        </SidebarGroupHeader>
        {isShown && (
          <SidebarGroupContent>
            <Entries placeholder='project' entries={entries} isFixed={isSearch}>
              {({ plugin, value }) => (
                <PluginView plugin={plugin} view={value.view} props={place} />
              )}
            </Entries>
          </SidebarGroupContent>
        )}
      </SidebarGroup>
    )
  );
}

function AppEntries({ search, ...place }: AppProps & { search: string }) {
  const entries = foundIn(useContributions(sidebar, 'app'), search);

  return (
    <Entries placeholder='app' entries={entries} isFixed={search !== ''}>
      {({ plugin, value }) => (
        <PluginView plugin={plugin} view={value.view} props={place} />
      )}
    </Entries>
  );
}

function BackendGroups(props: BackendProps) {
  // Not `Entries`, which would stop what is inside a group from being dragged.
  return useContributions(sidebar, 'backend')
    .toSorted((one, other) => one.value.label.localeCompare(other.value.label))
    .map(({ id, plugin, value }) => (
      <PluginView key={id} plugin={plugin} view={value.view} props={props} />
    ));
}

export const views = defineViews(sidebar, {
  projectGroups: ProjectGroups,
  appEntries: AppEntries,
  backendGroups: BackendGroups,
});
