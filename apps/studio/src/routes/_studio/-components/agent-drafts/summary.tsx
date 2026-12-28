import { useQuery } from '@tanstack/react-query';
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

  const parts = [
    counted(apps.pages.length, 'page'),
    counted(apps.components.length, 'component'),
    counted(apps.collections.length, 'collection'),
  ].filter((part) => part !== undefined);

  return <p className='text-muted-foreground'>{parts.join(' · ')}</p>;
}

function counted(count: number, name: string) {
  if (count === 0) {
    return undefined;
  }

  return `${count} new ${count === 1 ? name : `${name}s`}`;
}
