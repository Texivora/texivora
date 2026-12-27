import type { IconPackContent } from '@texivora/icons-plugin';
import { findIcons, iconTitle } from '@texivora/icons-plugin';
import { Button } from '@texivora/ui/components/button';
import { Input } from '@texivora/ui/components/input';
import { cn } from '@texivora/ui/lib/utils';
import { useState } from 'react';
import { PackIcon } from '../../../../-components/icons/drawing';

/** How many icons are shown at first, and added by Show more. */
const pageSize = 120;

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
  const found = findIcons({ names: Object.keys(icons), aliases: {} }, search);
  const news = new Set(added);

  return (
    <div className='flex min-h-0 flex-1 flex-col gap-3'>
      <Input
        type='search'
        aria-label='Search the icons of this pack'
        placeholder='Search'
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          setLimit(pageSize);
        }}
      />
      <p className='text-xs text-muted-foreground'>
        Click an icon to remove it, and again to keep it.
      </p>
      <div className='min-h-0 flex-1 overflow-y-auto rounded-lg border p-2'>
        <ul className='grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1'>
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
        </ul>
        {found.length === 0 && (
          <p
            role='status'
            className='py-6 text-center text-sm text-muted-foreground'
          >
            No icons match.
          </p>
        )}
        {found.length > limit && (
          <Button
            size='sm'
            variant='ghost'
            className='w-full cursor-pointer'
            onClick={() => setLimit(limit + pageSize)}
          >
            Show more
          </Button>
        )}
      </div>
    </div>
  );
}
