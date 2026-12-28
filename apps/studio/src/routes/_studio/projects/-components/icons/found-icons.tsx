import { useInfiniteQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { iconTitle } from '@texivora/icons-plugin';
import type { IconRef } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { type ComponentProps, useRef } from 'react';
import {
  foundIconsQueryOptions,
  type InstalledPack,
  iconPageSize,
} from '../../-utils/icons';
import { ListEnd } from '../list-end';
import { PackIcon } from './drawing';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

function FoundIconsArea({ ref, ...props }: ComponentProps<'div'>) {
  return (
    <div
      ref={ref}
      className='min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]'
      {...props}
    />
  );
}

function FoundIconsGrid(props: Omit<ComponentProps<'ul'>, 'className'>) {
  return (
    <ul className='grid grid-cols-8 justify-items-center gap-y-1' {...props} />
  );
}

function IconSkeletons({ count }: { count: number }) {
  return Array.from({ length: count }, (_, icon) => (
    <li
      key={`loading-${icon}`}
      className='flex size-8 items-center justify-center'
    >
      <Skeleton className='size-5' />
    </li>
  ));
}

/** The icons while it is not known yet which there are. */
export function FoundIconsSkeleton() {
  return (
    <FoundIconsArea>
      <FoundIconsGrid aria-hidden='true'>
        <IconSkeletons count={iconPageSize} />
      </FoundIconsGrid>
    </FoundIconsArea>
  );
}

/** The icons of the packs that match a search, more of them on the way down. */
export function FoundIcons({
  packs,
  search,
  isOnlyPack,
  onPick,
}: {
  packs: readonly InstalledPack[];
  search: string;
  /** Whether every icon there is comes from the same pack. */
  isOnlyPack: boolean;
  onPick: (icon: IconRef) => void;
}) {
  const { projectId } = projectRoute.useParams();
  const scroller = useRef<HTMLDivElement>(null);
  const found = useInfiniteQuery(
    foundIconsQueryOptions(projectId, packs, search),
  );
  const pages = found.data?.pages ?? [];
  const icons = pages.flatMap((page) => page.icons);
  const left = pages.at(-1)?.left ?? 0;
  const someFailed = pages.some(({ failed }) => failed > 0);

  if (found.isPending) {
    return <FoundIconsSkeleton />;
  }

  return (
    <FoundIconsArea
      // Another search starts at the top again.
      key={pages[0]?.list}
      ref={scroller}
      aria-busy={found.isFetching}
    >
      <FoundIconsGrid aria-label='Icons'>
        {icons.map(({ pack, packName, name, icon }) => {
          const title = isOnlyPack
            ? iconTitle(name)
            : `${iconTitle(name)} (${packName})`;

          return (
            <li key={`${pack} ${name}`}>
              <Button
                type='button'
                size='icon-sm'
                variant='ghost'
                title={title}
                aria-label={title}
                className='cursor-pointer'
                // They are of the search before, and can be of another pack.
                disabled={found.isPlaceholderData}
                onClick={() => onPick({ pack, name })}
              >
                {icon && <PackIcon icon={icon} />}
              </Button>
            </li>
          );
        })}
      </FoundIconsGrid>
      {left > 0 && !found.isError && (
        <div className='mt-1'>
          {!found.isFetching && (
            <ListEnd
              key={icons.length}
              scroller={scroller}
              margin='200px'
              onReach={() => void found.fetchNextPage()}
            />
          )}
          <FoundIconsGrid aria-hidden='true'>
            <IconSkeletons count={Math.min(left, iconPageSize)} />
          </FoundIconsGrid>
        </div>
      )}
      {(found.isError || someFailed) && (
        <div
          role='alert'
          className='flex flex-wrap items-center justify-center gap-2 py-4 text-sm text-muted-foreground'
        >
          {icons.length > 0
            ? 'Unable to load some of the icons.'
            : 'Unable to load the icons.'}
          <Button
            type='button'
            size='sm'
            variant='outline'
            className='cursor-pointer'
            onClick={() =>
              void (found.isError && found.data
                ? found.fetchNextPage()
                : found.refetch())
            }
          >
            Try again
          </Button>
        </div>
      )}
      {!found.isError && icons.length === 0 && (
        <p
          role='status'
          className='py-6 text-center text-sm text-muted-foreground'
        >
          No icons match.
        </p>
      )}
    </FoundIconsArea>
  );
}
