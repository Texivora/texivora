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
import { type AppProps, type PlaceProps, sidebar } from './index';
import { useFolded } from './use-folded';

/** Those that a search leaves, by their labels. */
function arranged<Entry extends { value: { label: string } }>(
  entries: readonly Entry[],
  search: string,
) {
  return entries
    .filter(({ value }) =>
      value.label.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
    )
    .toSorted((one, other) => one.value.label.localeCompare(other.value.label));
}

function ProjectGroups({ search, ...place }: PlaceProps & { search: string }) {
  const entries = arranged(useContributions(sidebar, 'project'), search);
  const [isFolded, toggle] = useFolded('project');
  const isShown = !isFolded || search !== '';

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
            {entries.map(({ id, plugin, value }) => (
              <PluginView
                key={id}
                plugin={plugin}
                view={value.view}
                props={place}
              />
            ))}
          </SidebarGroupContent>
        )}
      </SidebarGroup>
    )
  );
}

function AppEntries({ search, ...place }: AppProps & { search: string }) {
  return arranged(useContributions(sidebar, 'app'), search).map(
    ({ id, plugin, value }) => (
      <PluginView key={id} plugin={plugin} view={value.view} props={place} />
    ),
  );
}

export const views = defineViews(sidebar, {
  projectGroups: ProjectGroups,
  appEntries: AppEntries,
});
