import { useQueries, useQuery } from '@tanstack/react-query';
import type { ContentProps } from '@texivora/sidebar-plugin';
import { SidebarItem, SidebarNote } from '@texivora/sidebar-ui-plugin';
import { screenAddress } from '@texivora/tabs-plugin';
import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Fragment } from 'react';
import { applicationQueryOptions } from '../../routes/_studio/-utils/queries';
import { pagesQueryOptions } from '../../routes/_studio/projects/-utils/pages';
import { openApps } from '../../routes/_studio/projects/-utils/parts';

/** The pages of each app, which open in the form with what they say. */
export function PageLinks({ projectId, location, search }: ContentProps) {
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find(({ id }) => id === projectId);
  const apps = openApps(project?.parts ?? []);
  const lists = useQueries({
    queries: apps.map(({ id }) => pagesQueryOptions(projectId, id)),
  });
  const address = screenAddress({ projectId, screen: 'content' });
  const wanted = search.toLocaleLowerCase();
  const all = apps.flatMap(({ id }, index) =>
    (lists[index]?.data ?? []).map((page) => `${address}/${id}/${page.id}`),
  );
  // The form starts with the first one.
  const shown = location === address ? all[0] : location;
  const found = apps.map(({ id, name }, index) => ({
    id,
    name,
    pages: (lists[index]?.data ?? []).filter((page) =>
      page.name.toLocaleLowerCase().includes(wanted),
    ),
  }));
  const failed = lists.filter(({ isError }) => isError);

  return (
    <>
      {found
        .filter(({ pages }) => pages.length > 0)
        .map(({ id, name, pages }) => (
          <Fragment key={id}>
            {apps.length > 1 && <SidebarNote content={name} />}
            {pages.map((page) => {
              const href = `${address}/${id}/${page.id}`;

              return (
                <SidebarItem
                  key={page.id}
                  label={page.name}
                  icon='text'
                  href={href}
                  isActive={href === shown}
                />
              );
            })}
          </Fragment>
        ))}
      {lists.some(({ isPending }) => isPending) && (
        <SidebarItem label='' icon='text' isDisabled>
          <Skeleton className='h-3 w-20' />
        </SidebarItem>
      )}
      {failed.length > 0 && (
        <Button
          variant='ghost'
          size='sm'
          onClick={() => failed.forEach((list) => void list.refetch())}
        >
          Retry pages
        </Button>
      )}
      {lists.every(({ isSuccess }) => isSuccess) &&
        found.every(({ pages }) => pages.length === 0) && (
          <SidebarNote
            content={search ? 'No matching pages.' : 'No pages yet.'}
          />
        )}
    </>
  );
}
