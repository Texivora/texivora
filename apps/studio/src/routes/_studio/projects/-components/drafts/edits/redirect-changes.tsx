import { ArrowRight } from 'lucide-react';
import type { EditedRedirects } from '../../../-utils/app-edits';
import { Change, ChangeLabel, Changes } from './changes';
import { EditBadge, EditBar, EditPreview } from './layout';

type EditedRedirect = EditedRedirects['changes'][number];

const kinds = [
  { kind: 'added', label: 'New' },
  { kind: 'changed', label: 'Changed' },
  { kind: 'removed', label: 'Deleted' },
] as const;

function kindOf({ target, before }: EditedRedirect) {
  if (target === undefined) {
    return 'removed';
  }

  return before === undefined ? 'added' : 'changed';
}

/** How many redirects of each kind there are. */
export function RedirectCounts({
  redirects: { changes },
}: {
  redirects: EditedRedirects;
}) {
  return (
    <Changes>
      {kinds
        .map(({ kind, label }) => ({
          label,
          count: changes.filter((change) => kindOf(change) === kind).length,
        }))
        .filter(({ count }) => count > 0)
        .map(({ label, count }) => (
          <Change key={label}>
            <ChangeLabel>{label}</ChangeLabel>
            <dd>{count === 1 ? '1 address' : `${count} addresses`}</dd>
          </Change>
        ))}
    </Changes>
  );
}

/** Every redirect that differs, since no page shows them. */
export function RedirectsComparison({
  redirects: { name, changes },
}: {
  redirects: EditedRedirects;
}) {
  return (
    <EditPreview>
      <EditBar>
        <p className='truncate text-sm font-medium'>{name}</p>
      </EditBar>
      <ul className='divide-y overflow-y-auto rounded-lg border bg-background px-3 text-sm'>
        {changes.map((change) => (
          <li
            key={change.source}
            className='flex items-start justify-between gap-3 py-2'
          >
            <RedirectChange change={change} />
            <EditBadge change={kindOf(change)} />
          </li>
        ))}
      </ul>
    </EditPreview>
  );
}

function RedirectChange({
  change: { source, target, before },
}: {
  change: EditedRedirect;
}) {
  return (
    <p className='flex min-w-0 flex-wrap items-center gap-x-2'>
      <span className='font-medium break-all'>{source}</span>
      <ArrowRight
        aria-label='to'
        className='size-3.5 shrink-0 text-muted-foreground'
      />
      {before !== undefined && (
        <del className='break-all text-muted-foreground'>{before}</del>
      )}
      {target !== undefined && <span className='break-all'>{target}</span>}
    </p>
  );
}
