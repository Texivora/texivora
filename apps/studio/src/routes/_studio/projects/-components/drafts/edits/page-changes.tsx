import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';
import type { EditedPage } from '../../../-utils/app-edits';

/** How many elements of a kind are named before the rest are only counted. */
const namedElements = 6;

const details = [
  { key: 'name', label: 'Name' },
  { key: 'address', label: 'Address' },
  { key: 'title', label: 'Title' },
  { key: 'description', label: 'Description' },
] as const;
const elements = [
  { key: 'added', label: 'Added', className: 'text-success' },
  { key: 'changed', label: 'Changed', className: 'text-info' },
  { key: 'removed', label: 'Removed', className: 'text-destructive' },
] as const;

/** What differs between a page and how the project has it. */
export function PageChanges({ page }: { page: EditedPage }) {
  const { before, elements: changes } = page;

  if (!before || !changes) {
    return null;
  }

  return (
    <dl className='space-y-1.5 text-xs'>
      {details.map(
        ({ key, label }) =>
          before[key] !== page[key] && (
            <Change key={key}>
              <ChangeLabel>{label}</ChangeLabel>
              <dd className='min-w-0 break-words'>
                <del className='text-muted-foreground'>
                  {before[key] || 'None'}
                </del>{' '}
                {page[key] || 'None'}
              </dd>
            </Change>
          ),
      )}
      {elements.map(
        ({ key, label, className }) =>
          changes[key].length > 0 && (
            <Change key={key}>
              <ChangeLabel className={className}>{label}</ChangeLabel>
              <dd className='min-w-0'>
                <ul className='space-y-1 break-words'>
                  {changes[key].slice(0, namedElements).map((element) => (
                    <li key={element.id}>
                      {element.before && (
                        <>
                          <del className='text-muted-foreground'>
                            {element.before}
                          </del>{' '}
                        </>
                      )}
                      {element.name}
                    </li>
                  ))}
                  {changes[key].length > namedElements && (
                    <li className='text-muted-foreground'>
                      and {changes[key].length - namedElements} more
                    </li>
                  )}
                </ul>
              </dd>
            </Change>
          ),
      )}
    </dl>
  );
}

function Change({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('grid grid-cols-[5rem_minmax(0,1fr)] gap-2', className)}
      {...props}
    />
  );
}

function ChangeLabel({ className, ...props }: ComponentProps<'dt'>) {
  return (
    <dt
      className={cn('font-medium text-muted-foreground', className)}
      {...props}
    />
  );
}
