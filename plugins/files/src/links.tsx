import type { ContentProps } from '@texivora/sidebar-plugin';
import { SidebarItem, SidebarNote } from '@texivora/sidebar-ui-plugin';
import { screenAddress } from '@texivora/tabs-plugin';
import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { useProjectFiles } from './use-project-files';

/** Each file, after the screen with all of them, where new ones are added. */
export function FileLinks({
  projectId,
  location,
  opened,
  search,
}: ContentProps) {
  const files = useProjectFiles(projectId);
  const address = screenAddress({ projectId, screen: 'files' });
  const isShown = location === address;
  const current = opened?.split('/')[0];
  const wanted = search.toLocaleLowerCase();
  const found = files.data?.filter(({ name }) =>
    name.toLocaleLowerCase().includes(wanted),
  );

  return (
    <>
      {!search && (
        <SidebarItem
          label='All files'
          icon='folder'
          href={address}
          isActive={isShown && !current}
        />
      )}
      {found?.map(({ id, name }) => (
        <SidebarItem
          key={id}
          label={name}
          icon='file'
          href={`${address}?opened=${encodeURIComponent(id)}`}
          isActive={isShown && id === current}
        />
      ))}
      {files.isPending && (
        <SidebarItem label='' icon='file' isDisabled>
          <Skeleton className='h-3 w-24' />
        </SidebarItem>
      )}
      {files.isError && (
        <Button variant='ghost' size='sm' onClick={() => void files.refetch()}>
          Retry files
        </Button>
      )}
      {search && found?.length === 0 && (
        <SidebarNote content='No matching files.' />
      )}
    </>
  );
}
