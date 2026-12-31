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
import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { MoreHorizontal } from 'lucide-react';
import { type MouseEvent, type ReactNode, useState } from 'react';
import { Entries } from './entries';
import {
  type BackendProps,
  type ContentProps,
  type ResourcesProps,
  sidebar,
} from './index';
import { useFolded } from './kept';

function Resources({ apps, ...place }: ResourcesProps) {
  const [isOpen, setIsOpen] = useState(false);
  const ofProject = useContributions(sidebar, 'project');
  const ofApp = useContributions(sidebar, 'app');

  /** Also for a link in the menu of a right click on an entry. */
  function closeAfterLink({ target }: MouseEvent) {
    if (target instanceof Element && target.closest('a')) {
      setIsOpen(false);
    }
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          size='icon-xs'
          aria-label='Project resources'
          title='Project resources'
          className='ml-auto shrink-0 text-muted-foreground'
        >
          <MoreHorizontal />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='end'
        className='w-56 gap-1 p-1'
        onClick={closeAfterLink}
        // A middle click opens a link in a new tab.
        onAuxClick={(event) => {
          if (event.button === 1) {
            closeAfterLink(event);
          }
        }}
      >
        <PopoverTitle className='sr-only'>Project resources</PopoverTitle>
        <div>
          <Entries placeholder='project' entries={ofProject}>
            {({ plugin, value }) => (
              <PluginView plugin={plugin} view={value.view} props={place} />
            )}
          </Entries>
        </div>
        {apps.map(({ id, name }) => (
          <section
            key={id}
            aria-label={name}
            // The plugins decide who gets an entry, and there may be none.
            className='border-t pt-1 not-has-[a]:hidden'
          >
            {apps.length > 1 && (
              <h3 className='truncate px-2 py-1 text-xs text-muted-foreground'>
                {name}
              </h3>
            )}
            <Entries placeholder='app' entries={ofApp}>
              {({ plugin, value }) => (
                <PluginView
                  plugin={plugin}
                  view={value.view}
                  props={{ ...place, appId: id }}
                />
              )}
            </Entries>
          </section>
        ))}
      </PopoverContent>
    </Popover>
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

function ContentGroup({
  id,
  label,
  isSearching,
  children,
}: {
  id: string;
  label: string;
  isSearching: boolean;
  children: ReactNode;
}) {
  const [isUnfolded, toggle] = useFolded(id);
  // Whatever someone looks for shows, also in a group that is folded away.
  const isOpen = isSearching || isUnfolded;

  return (
    <SidebarGroup>
      <SidebarGroupHeader>
        <SidebarGroupTrigger
          label={label}
          isOpen={isOpen}
          onToggle={() => {
            if (!isSearching) {
              toggle();
            }
          }}
        />
      </SidebarGroupHeader>
      {isOpen && <SidebarGroupContent>{children}</SidebarGroupContent>}
    </SidebarGroup>
  );
}

function ContentGroups(props: ContentProps) {
  return useContributions(sidebar, 'content')
    .toSorted((one, other) => one.value.label.localeCompare(other.value.label))
    .map(({ id, plugin, value }) => (
      <ContentGroup
        key={id}
        id={id}
        label={value.label}
        isSearching={props.search !== ''}
      >
        <PluginView plugin={plugin} view={value.view} props={props} />
      </ContentGroup>
    ));
}

export const views = defineViews(sidebar, {
  resources: Resources,
  backendGroups: BackendGroups,
  contentGroups: ContentGroups,
});
