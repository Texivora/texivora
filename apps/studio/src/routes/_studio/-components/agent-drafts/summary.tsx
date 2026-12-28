import { useQuery } from '@tanstack/react-query';
import { Badge } from '@texivora/ui/components/badge';
import { themeChangesQueryOptions } from '../../-utils/agent-drafts';
import type { DraftNotification } from '../../-utils/notifications';
import { appDraftsQueryOptions } from '../../projects/-utils/app-drafts';
import { ThemeChangeChip } from './theme-change-chip';

/** How many changes are shown before the rest are only counted. */
const shownChanges = 6;

/** What is in a draft, in a line or two. */
export function DraftSummary({ draft }: { draft: DraftNotification }) {
  return draft.change === 'theme' ? (
    <ThemeSummary draft={draft} />
  ) : (
    <AppSummary draft={draft} />
  );
}

function ThemeSummary({ draft }: { draft: DraftNotification }) {
  const { data: changes } = useQuery(
    themeChangesQueryOptions(draft.projectId, draft.id),
  );

  if (!changes) {
    return null;
  }

  return (
    <ul aria-label='Changes' className='flex flex-wrap gap-1.5'>
      {changes.slice(0, shownChanges).map((change) => (
        <li key={`${change.kind}/${change.id}`}>
          <ThemeChangeChip change={change} />
        </li>
      ))}
      {changes.length > shownChanges && (
        <li className='py-0.5 text-muted-foreground'>
          and {changes.length - shownChanges} more
        </li>
      )}
    </ul>
  );
}

function AppSummary({ draft }: { draft: DraftNotification }) {
  const { data: apps } = useQuery({
    ...appDraftsQueryOptions(draft.projectId),
    select: (drafts) => drafts.find(({ id }) => id === draft.id),
  });

  if (!apps) {
    return null;
  }

  const {
    pages,
    components,
    variables,
    collections,
    items,
    settings,
    removed,
  } = apps;
  const parts = [
    counted(pages.filter(({ isNew }) => isNew).length, 'page'),
    counted(components.filter(({ isNew }) => isNew).length, 'component'),
    counted(collections.filter(({ isNew }) => isNew).length, 'collection'),
    counted(items.filter(({ isNew }) => isNew).length, 'item'),
  ].filter((part) => part !== undefined);

  const changed = [
    ...[...pages, ...components, ...variables, ...collections, ...items].filter(
      ({ isNew }) => !isNew,
    ),
    ...settings,
  ];
  const chips = [
    ...removed.map(({ id, name }) => ({
      id,
      label: `Deletes ${name}`,
      variant: 'destructive' as const,
    })),
    ...changed.map(({ id, name }) => ({
      id,
      label: name,
      variant: 'info' as const,
    })),
  ];

  return (
    <div className='grid gap-1.5'>
      {chips.length > 0 && (
        <ul aria-label='Changes' className='flex flex-wrap gap-1.5'>
          {chips.slice(0, shownChanges).map(({ id, label, variant }) => (
            <li key={id}>
              <Badge variant={variant}>{label}</Badge>
            </li>
          ))}
          {chips.length > shownChanges && (
            <li className='py-0.5 text-muted-foreground'>
              and {chips.length - shownChanges} more
            </li>
          )}
        </ul>
      )}
      {parts.length > 0 && (
        <p className='text-muted-foreground'>{parts.join(' · ')}</p>
      )}
    </div>
  );
}

function counted(count: number, name: string) {
  if (count === 0) {
    return undefined;
  }

  return `${count} new ${count === 1 ? name : `${name}s`}`;
}
