import { Badge } from '@texivora/ui/components/badge';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps, ReactNode } from 'react';
import type {
  EditedComponent,
  EditedItem,
  EditedName,
  EditedPage,
  EditedVariable,
  PluginAct,
} from '../../../-utils/app-edits';
import { textChanges } from '../../../-utils/text-changes';
import { EditBar, EditGroup, EditItem } from './layout';

/** How many elements or pages are named before the rest are only counted. */
const namedItems = 6;

const details = [
  { key: 'name', label: 'Name' },
  { key: 'address', label: 'Address' },
] as const;
const elements = [
  { key: 'added', label: 'Added', className: 'text-success' },
  { key: 'changed', label: 'Changed', className: 'text-info' },
  { key: 'removed', label: 'Removed', className: 'text-destructive' },
] as const;

const textChangeStyles = {
  ins: 'bg-success-muted no-underline',
  del: 'me-1 bg-destructive-muted',
  span: undefined,
};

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
      {page.settings.map((setting) => (
        <DetailChange key={setting.label} {...setting} />
      ))}
      <ElementChanges changes={changes} />
    </Changes>
  );
}

/** What differs between a component and how the project has it, and where. */
export function ComponentChanges({
  component: { name, before, elements: changes, ...uses },
}: {
  component: EditedComponent;
}) {
  return (
    <Changes>
      <DetailChange label='Name' before={before.name} after={name} />
      <ElementChanges changes={changes} />
      <ShownOn {...uses} />
    </Changes>
  );
}

/** What differs between a variable and how the project has it, and where. */
export function VariableChanges({
  variable: { name, source, before, columns, ...uses },
}: {
  variable: EditedVariable;
}) {
  return (
    <Changes>
      <DetailChange label='Name' before={before.name} after={name} />
      {source !== before.source && (
        <Change>
          <ChangeLabel>Reads</ChangeLabel>
          <dd className='min-w-0 space-y-1 font-mono break-words whitespace-pre-wrap'>
            <del className='block text-muted-foreground'>{before.source}</del>
            <p>{source}</p>
          </dd>
        </Change>
      )}
      <ColumnChange label='New columns' columns={columns.added} />
      <ColumnChange label='Gone' columns={columns.removed} />
      <ShownOn {...uses} />
    </Changes>
  );
}

/** What differs between an item and what sites show of it, or all of a new one. */
export function ItemChanges({
  item: { address, published, before, fields, usedOn },
}: {
  item: EditedItem;
}) {
  return (
    <Changes>
      {before && (
        <DetailChange label='Address' before={before.address} after={address} />
      )}
      {(before?.published ?? true) !== published && (
        <Change>
          <ChangeLabel>On sites</ChangeLabel>
          <dd>{published ? 'Shown from now on' : 'Not shown'}</dd>
        </Change>
      )}
      {fields.map((field) => (
        <Change key={field.id}>
          <ChangeLabel className='break-words'>{field.name}</ChangeLabel>
          <TextChange before={field.before} after={field.after} />
        </Change>
      ))}
      {published && (
        // A page can show only some items of a collection.
        <ShownOn label='Can show on' usedOn={usedOn} elsewhere={false} />
      )}
    </Changes>
  );
}

/** What the app is called now, and from then on. */
export function NameChanges({
  rename: { before, after },
}: {
  rename: EditedName;
}) {
  return (
    <Changes>
      <DetailChange label='Name' before={before.name} after={after} />
    </Changes>
  );
}

/** What a plugin is given for what it does. */
export function PluginValues({ act: { values } }: { act: PluginAct }) {
  return (
    <Changes>
      {values.map(({ label, value }, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a list can repeat them
        <Change key={index}>
          <ChangeLabel className='break-words'>{label}</ChangeLabel>
          <dd className='min-w-0 break-words whitespace-pre-line'>{value}</dd>
        </Change>
      ))}
    </Changes>
  );
}

/** What plugins do once a new app is there, which nobody decides one by one. */
export function PluginActs({ acts }: { acts: readonly PluginAct[] }) {
  if (acts.length === 0) {
    return null;
  }

  return (
    <EditGroup
      title='Plugins'
      description='Plugins do these as soon as the app is added.'
    >
      {acts.map((act) => (
        <EditItem key={act.id}>
          <EditBar>
            <span className='min-w-0 break-words'>{act.name}</span>
            <Badge variant='secondary'>{act.plugin}</Badge>
          </EditBar>
          <PluginValues act={act} />
          <PluginWarning act={act} />
        </EditItem>
      ))}
    </EditGroup>
  );
}

/** Warns that accepting something replaces what a person saved. */
export function ChangedSince({
  children = 'This was saved again after the agent started on it. Accepting replaces what was saved.',
}: {
  children?: ReactNode;
}) {
  return <p className='rounded-md bg-warning-muted p-2 text-xs'>{children}</p>;
}

/** The same for a plugin, of which only it knows what it replaces. */
export function PluginWarning({
  act: {
    before: { changedSince, wasStarted },
  },
}: {
  act: PluginAct;
}) {
  if (wasStarted) {
    return (
      <ChangedSince>
        This was accepted before, but never said that it finished. Look whether
        it is done already. If not, accept it again.
      </ChangedSince>
    );
  }

  return changedSince ? (
    <ChangedSince>
      Something was saved with this plugin after the agent prepared this.
      Accepting can replace it.
    </ChangedSince>
  ) : null;
}

/** Only what changed in a text, with a few words around it. */
export function TextChange({
  before,
  after,
}: {
  before: string;
  after: string;
}) {
  if (!before || !after) {
    return (
      <dd className='line-clamp-4 min-w-0 break-words whitespace-pre-line'>
        {after || <del className='text-muted-foreground'>{before}</del>}
      </dd>
    );
  }

  return (
    <dd className='line-clamp-[12] min-w-0 break-words whitespace-pre-line'>
      {textChanges(before, after).map(({ kind: Part, text }, index) => (
        <Part
          // biome-ignore lint/suspicious/noArrayIndexKey: parts of fixed text
          key={index}
          className={textChangeStyles[Part]}
        >
          {text}
        </Part>
      ))}
    </dd>
  );
}

function ColumnChange({
  label,
  columns,
}: {
  label: string;
  columns: EditedVariable['columns']['added'];
}) {
  if (columns.length === 0) {
    return null;
  }

  return (
    <Change>
      <ChangeLabel>{label}</ChangeLabel>
      <dd className='min-w-0 break-words'>
        {columns.map(({ name }) => name).join(', ')}
      </dd>
    </Change>
  );
}

export function ShownOn({
  label = 'Shown on',
  usedOn,
  elsewhere,
}: Pick<EditedVariable, 'usedOn' | 'elsewhere'> & { label?: string }) {
  const more = usedOn.length - namedItems;

  return (
    <Change>
      <ChangeLabel>{label}</ChangeLabel>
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
  );
}

export function DetailChange({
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

export function ElementChanges({
  changes,
}: {
  changes: EditedComponent['elements'];
}) {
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

export function Changes({ className, ...props }: ComponentProps<'dl'>) {
  return <dl className={cn('space-y-1.5 text-xs', className)} {...props} />;
}

export function Change({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('grid grid-cols-[5rem_minmax(0,1fr)] gap-2', className)}
      {...props}
    />
  );
}

export function ChangeLabel({ className, ...props }: ComponentProps<'dt'>) {
  return (
    <dt
      className={cn('font-medium text-muted-foreground', className)}
      {...props}
    />
  );
}
