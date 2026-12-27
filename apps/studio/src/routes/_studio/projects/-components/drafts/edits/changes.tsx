import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';
import type { EditedComponent, EditedPage } from '../../../-utils/app-edits';

/** How many elements or pages are named before the rest are only counted. */
const namedItems = 6;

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

/** What differs between a page and how the app has it. */
export function PageChanges({ page }: { page: EditedPage }) {
  const { before, elements: changes } = page;

  if (!before || !changes) {
    return null;
  }

  return (
    <Changes>
      {details.map(({ key, label }) => (
        <DetailChange
          key={key}
          label={label}
          before={before[key]}
          after={page[key]}
        />
      ))}
      <ElementChanges changes={changes} />
    </Changes>
  );
}

/** What differs between a component and how the project has it, and where. */
export function ComponentChanges({
  component: { name, before, elements: changes, usedOn, elsewhere },
}: {
  component: EditedComponent;
}) {
  const more = usedOn.length - namedItems;

  return (
    <Changes>
      <DetailChange label='Name' before={before.name} after={name} />
      <ElementChanges changes={changes} />
      <Change>
        <ChangeLabel>Shown on</ChangeLabel>
        <dd className='min-w-0 break-words'>
          {usedOn.slice(0, namedItems).join(', ') || 'No page of this app'}
          {more > 0 && ` and ${more} more`}
          {elsewhere && (
            <p className='text-muted-foreground'>
              Other apps of the project offer it too, and get the changes.
            </p>
          )}
        </dd>
      </Change>
    </Changes>
  );
}

function DetailChange({
  label,
  before,
  after,
}: {
  label: string;
  before: string;
  after: string;
}) {
  if (before === after) {
    return null;
  }

  return (
    <Change>
      <ChangeLabel>{label}</ChangeLabel>
      <dd className='min-w-0 break-words'>
        <del className='text-muted-foreground'>{before || 'None'}</del>{' '}
        {after || 'None'}
      </dd>
    </Change>
  );
}

function ElementChanges({ changes }: { changes: EditedComponent['elements'] }) {
  return elements.map(
    ({ key, label, className }) =>
      changes[key].length > 0 && (
        <Change key={key}>
          <ChangeLabel className={className}>{label}</ChangeLabel>
          <dd className='min-w-0'>
            <ul className='space-y-1 break-words'>
              {changes[key].slice(0, namedItems).map((element) => (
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
              {changes[key].length > namedItems && (
                <li className='text-muted-foreground'>
                  and {changes[key].length - namedItems} more
                </li>
              )}
            </ul>
          </dd>
        </Change>
      ),
  );
}

function Changes({ className, ...props }: ComponentProps<'dl'>) {
  return <dl className={cn('space-y-1.5 text-xs', className)} {...props} />;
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
