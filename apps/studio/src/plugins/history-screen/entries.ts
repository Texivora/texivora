import { infiniteQueryOptions } from '@tanstack/react-query';
import { listHistory } from '../../server/functions';

type HistoryPage = Awaited<ReturnType<typeof listHistory>>;
export type HistoryEntry = HistoryPage['entries'][number];
type HistoryEvent = Extract<HistoryEntry, { kind: 'event' }>['event'];
type KeptDraft = Extract<HistoryEntry, { kind: 'draft' }>;

/** The history of a project, newest first, read in parts. */
export function historyQueryOptions(projectId: string) {
  return infiniteQueryOptions({
    queryKey: ['history', projectId],
    queryFn: ({ pageParam }) =>
      listHistory({
        data: { projectId, ...(pageParam && { before: pageParam }) },
      }),
    initialPageParam: null as HistoryPage['next'],
    getNextPageParam: ({ next }) => next,
    // Everything that is saved adds to it.
    staleTime: 0,
  });
}

/** The same thing done a few times in a row, as one entry. */
export type HistoryRun = {
  entry: HistoryEntry;
  title: string;
  detail: string;
  times: number;
};

const eventTitles: Record<HistoryEvent, string> = {
  'project.created': 'Created the project',
  'project.unpublished': 'Took a site offline',
  'project.release_restored': 'Made an earlier release live again',
  'project.auto_publish_enabled': 'Turned on automatic publishing',
  'project.auto_publish_disabled': 'Turned off automatic publishing',
  'part.added': 'Added an app',
  'part.archived': 'Archived an app',
  'part.restored': 'Restored an app',
  'part.renamed': 'Renamed an app',
  'part.copied': 'Copied an app',
  'page.deleted': 'Deleted a page',
  'collection.created': 'Added a collection',
  'collection.saved': 'Changed a collection',
  'collection.deleted': 'Deleted a collection',
  'collection.field_erased': 'Erased a field of a collection',
  'item.created': 'Added an item',
  'item.saved': 'Changed an item',
  'item.published': 'Published an item',
  'item.unpublished': 'Unpublished an item',
  'item.deleted': 'Deleted an item',
  'items.deleted': 'Deleted items',
  'items.reordered': 'Reordered items',
  'items.sampled': 'Added sample items',
  'items.copied': 'Copied items',
  'project_asset.uploaded': 'Uploaded an image',
  'project_asset.deleted': 'Deleted an image',
  'plugin.installed': 'Installed a plugin',
  'plugin.removed': 'Removed a plugin',
  'site_domain.added': 'Added a domain',
  'site_domain.removed': 'Removed a domain',
  'site_redirect.saved': 'Saved a redirect',
  'site_redirect.removed': 'Removed a redirect',
  'app_draft.accepted': 'Added an app from an agent',
  'app_draft.edits_accepted': 'Accepted changes of an agent',
};

function draftTitle({ draft, name, outcome }: KeptDraft) {
  const app = name ? `“${name}”` : 'an app';

  if (outcome === 'discarded') {
    switch (draft) {
      case 'theme':
        return 'Discarded changes to the theme';
      case 'app':
        return `Discarded the new app ${app}`;
      default:
        return `Discarded changes to ${app}`;
    }
  }

  switch (draft) {
    case 'theme':
      return 'Changed the theme';
    case 'app':
      return `Added the app ${app}`;
    default:
      return `Changed ${app}`;
  }
}

function titleOf(entry: HistoryEntry) {
  switch (entry.kind) {
    case 'page':
      return `${entry.revision === 1 ? 'Added' : 'Changed'} the page “${entry.name}”`;
    case 'components':
      return 'Changed components';
    case 'theme':
      return 'Changed the theme';
    case 'variables':
      return 'Changed variables';
    case 'release':
      return entry.app
        ? `Published “${entry.app}” as release #${entry.number}`
        : `Published release #${entry.number}`;
    case 'draft':
      return draftTitle(entry);
    case 'plugin':
      return `${entry.plugin}: ${entry.label}`;
    default:
      return eventTitles[entry.event];
  }
}

/** Who did it, and for whom. */
function whoOf(entry: HistoryEntry) {
  const person = entry.person ?? 'Someone';

  if (!entry.agent) {
    return person;
  }

  if (entry.kind !== 'draft') {
    return `${entry.agent} for ${person}`;
  }

  return entry.byAgent
    ? `Saved by ${entry.agent} for ${person}`
    : `Made by ${entry.agent}, ${entry.outcome} by ${person}`;
}

const kinds: Record<string, string> = {
  redirects: 'redirects',
  name: 'the name',
  image: 'an image',
  action: 'something of a plugin',
};

function changeName({ kind, name, isRemoved }: KeptDraft['changes'][number]) {
  // Its new name is in the title already.
  const label =
    kind === 'name' ? 'the name' : (name ?? kinds[kind] ?? `a ${kind}`);

  return isRemoved ? `${label} (deleted)` : label;
}

/** Names the first few things that a draft changed. */
function changedIn({ draft, changes, changeCount }: KeptDraft) {
  if (draft === 'theme') {
    return '';
  }

  const more = changeCount - changes.length;

  return new Intl.ListFormat('en').format([
    ...changes.map(changeName),
    ...(more > 0 ? [`${more} more`] : []),
  ]);
}

function detailOf(entry: HistoryEntry) {
  return [whoOf(entry), entry.kind === 'draft' ? changedIn(entry) : '']
    .filter(Boolean)
    .join(' · ');
}

const day = new Intl.DateTimeFormat('en', { dateStyle: 'full' });

/** The entries of each day, with what was done again and again as one. */
export function historyDays(entries: readonly HistoryEntry[]) {
  const days: { title: string; runs: HistoryRun[] }[] = [];

  for (const entry of entries) {
    const title = day.format(entry.at);
    const today = days.at(-1)?.title === title ? days.at(-1)! : undefined;
    const runs = today?.runs ?? [];
    const run = { entry, title: titleOf(entry), detail: detailOf(entry) };
    const last = runs.at(-1);

    if (!today) {
      days.push({ title, runs });
    }

    if (
      last &&
      entry.kind !== 'draft' &&
      last.title === run.title &&
      last.detail === run.detail
    ) {
      last.times += 1;
    } else {
      runs.push({ ...run, times: 1 });
    }
  }

  return days;
}
