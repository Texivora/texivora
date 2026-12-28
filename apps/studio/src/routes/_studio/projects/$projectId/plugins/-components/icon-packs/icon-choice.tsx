import type { IconPackContent } from '@texivora/icons-plugin';
import { findIcons, iconTitle } from '@texivora/icons-plugin';
import { Button } from '@texivora/ui/components/button';
import { SearchInput } from '@texivora/ui/components/search-input';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import { type ComponentProps, useRef, useState } from 'react';
import { PackIcon } from '../../../../-components/icons/drawing';
import { ListEnd } from '../../../../-components/list-end';

/** How many icons are shown at first, and each time the end is near. */
const pageSize = 120;

const placeholders = Array.from({ length: pageSize }, (_, icon) => `${icon}`);

function IconChoiceArea(props: Omit<ComponentProps<'div'>, 'className'>) {
  return <div className='flex min-h-0 flex-1 flex-col gap-3' {...props} />;
}

function IconChoiceSearch(
  props: Omit<ComponentProps<typeof SearchInput>, 'aria-label' | 'placeholder'>,
) {
  return (
    <SearchInput
      aria-label='Search the icons of this pack'
      placeholder='Search'
      {...props}
    />
  );
}

function IconChoiceHint() {
  return (
    <p className='text-xs text-muted-foreground'>
      Click an icon to remove it, and again to keep it.
    </p>
  );
}

function IconChoiceScroller({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'min-h-0 flex-1 overflow-y-auto rounded-lg border p-2 [scrollbar-gutter:stable]',
        className,
      )}
      {...props}
    />
  );
}

function IconChoiceGrid(props: Omit<ComponentProps<'ul'>, 'className'>) {
  return (
    <ul
      className='grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1'
      {...props}
    />
  );
}

/** The icons of a pack while they load. */
export function IconChoiceSkeleton() {
  return (
    <IconChoiceArea>
      <IconChoiceSearch disabled value='' onValueChange={() => undefined} />
      <IconChoiceHint />
      <IconChoiceScroller aria-hidden='true' className='overflow-y-hidden'>
        <IconChoiceGrid>
          {placeholders.map((icon) => (
            <li key={icon} className='flex h-9 items-center justify-center'>
              <Skeleton className='size-5' />
            </li>
          ))}
        </IconChoiceGrid>
      </IconChoiceScroller>
    </IconChoiceArea>
  );
}

/** The icons of a pack, to click the ones that have to go. */
export function IconChoice({
  icons,
  added,
  removed,
  onToggle,
}: {
  icons: IconPackContent['icons'];
  /** The names of the ones that are new or drawn anew. */
  added: readonly string[];
  removed: ReadonlySet<string>;
  onToggle: (name: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const scroller = useRef<HTMLDivElement>(null);
  const found = findIcons({ names: Object.keys(icons), aliases: {} }, search);
  const news = new Set(added);

  return (
    <IconChoiceArea>
      <IconChoiceSearch
        value={search}
        onValueChange={(next) => {
          setSearch(next);
          setLimit(pageSize);
        }}
      />
      <IconChoiceHint />
      <IconChoiceScroller ref={scroller}>
        <IconChoiceGrid>
          {found.slice(0, limit).map((name) => (
            <li key={name}>
              <Button
                size='icon'
                variant='ghost'
                title={iconTitle(name)}
                aria-label={`Remove ${iconTitle(name)}`}
                aria-pressed={removed.has(name)}
                className={cn(
                  'relative w-full cursor-pointer',
                  news.has(name) && 'bg-primary/10',
                  removed.has(name) &&
                    'text-destructive opacity-60 after:absolute after:h-px after:w-8 after:-rotate-45 after:bg-destructive',
                )}
                onClick={() => onToggle(name)}
              >
                <PackIcon icon={icons[name]!} />
              </Button>
            </li>
          ))}
        </IconChoiceGrid>
        {found.length === 0 && (
          <p
            role='status'
            className='py-6 text-center text-sm text-muted-foreground'
          >
            No icons match.
          </p>
        )}
        {found.length > limit && (
          <ListEnd
            key={`${search}:${limit}`}
            scroller={scroller}
            margin='200px'
            onReach={() => setLimit(limit + pageSize)}
          />
        )}
      </IconChoiceScroller>
    </IconChoiceArea>
  );
}
