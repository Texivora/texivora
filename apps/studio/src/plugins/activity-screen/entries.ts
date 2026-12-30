import {
  infiniteQueryOptions,
  mutationOptions,
  queryOptions,
} from '@tanstack/react-query';
import { refreshApp } from '../../routes/_studio/projects/-utils/app-drafts';
import { componentsQueryOptions } from '../../routes/_studio/projects/-utils/components';
import { publishAfterSave } from '../../routes/_studio/projects/-utils/releases';
import { variablesQueryOptions } from '../../routes/_studio/projects/-utils/saved-variables';
import { themeQueryOptions } from '../../routes/_studio/projects/-utils/theme';
import {
  drawActivityEntry,
  listActivity,
  openActivityEntry,
  recoverActivity,
} from '../../server/functions';

type ActivityPage = Awaited<ReturnType<typeof listActivity>>;
export type ActivityEntry = ActivityPage['entries'][number];
type KeptEvent = Extract<ActivityEntry, { kind: 'event' }>;
type ActivityEvent = KeptEvent['event'];
type OpenedEntry = Awaited<ReturnType<typeof openActivityEntry>>;
export type ActivityChange = OpenedEntry['changes'][number];
type KeptDraft = Extract<ActivityEntry, { kind: 'draft' }>;

/** The activity of a project, newest first, read in parts. */
export function activityQueryOptions(projectId: string) {
  return infiniteQueryOptions({
    queryKey: ['activity', projectId],
    queryFn: ({ pageParam }) =>
      listActivity({
        data: { projectId, ...(pageParam && { before: pageParam }) },
      }),
    initialPageParam: null as ActivityPage['next'],
    getNextPageParam: ({ next }) => next,
    // Everything that is saved adds to it.
    staleTime: 0,
  });
}

/** What one entry changed. */
export function activityEntryQueryOptions(
  projectId: string,
  key: string,
  from: number | undefined,
) {
  return queryOptions({
    queryKey: ['activity', projectId, 'entry', key, from],
    queryFn: () =>
      openActivityEntry({ data: { projectId, key, ...(from && { from }) } }),
    retry: false,
  });
}

/** The app as it was before or after an entry. */
export function activityDrawingQueryOptions(
  projectId: string,
  key: string,
  version: 'before' | 'after',
  from: number | undefined,
) {
  return queryOptions({
    queryKey: ['activity', projectId, 'entry', key, from, version],
    queryFn: () =>
      drawActivityEntry({
        data: { projectId, key, version, ...(from && { from }) },
      }),
    retry: false,
  });
}

/** Saves things as they were, then publishes the apps that do that. */
async function recoverAndPublish(input: Parameters<typeof recoverActivity>[0]) {
  const { results, appIds } = await recoverActivity(input);
  const autoPublished: NonNullable<
    Awaited<ReturnType<typeof publishAfterSave>>
  >[] = [];

  for (const appId of appIds) {
    const outcome = await publishAfterSave(input.data.projectId, appId);

    if (outcome) {
      autoPublished.push(outcome);
    }
  }

  return { results, appIds, autoPublished };
}

export function recoverMutationOptions(projectId: string) {
  return mutationOptions({
    mutationFn: recoverAndPublish,
    // Some of it can be saved also when the rest failed.
    onSettled: (result, _error, _input, _context, { client }) =>
      Promise.all([
        ...(result?.appIds ?? []).map((appId) =>
          refreshApp(client, projectId, appId),
        ),
        client.invalidateQueries({
          queryKey: activityQueryOptions(projectId).queryKey,
          exact: true,
        }),
        ...[
          componentsQueryOptions(projectId),
          variablesQueryOptions(projectId),
          themeQueryOptions(projectId),
        ].map(({ queryKey }) => client.invalidateQueries({ queryKey })),
      ]),
  });
}

/** The revision an entry saved, if it can show what that changed. */
function revisionOf(entry: ActivityEntry) {
  return 'revision' in entry ? entry.revision : undefined;
}

/** What the address says of an entry that can be opened. */
export function openedBy({ entry, from }: ActivityRun) {
  const isDeletion =
    entry.kind === 'event' && entry.event === 'page.deleted' && entry.page;

  return entry.kind === 'draft' || isDeletion || from !== undefined
    ? { entry: entry.key, from: from === revisionOf(entry) ? undefined : from }
    : undefined;
}

/** The same thing done a few times in a row, as one entry. */
export type ActivityRun = {
  /** The last of them. */
  entry: ActivityEntry;
  /** The revision that the first of them saved. */
  from: number | undefined;
  title: string;
  detail: string;
  times: number;
};

const eventTitles: Record<ActivityEvent, string> = {
  'project.created': 'Created the project',
  'application.created': 'Added the project',
  'application.updated': 'Changed the name or description of the project',
  'project.unpublished': 'Took a site offline',
  'project.address_changed': 'Changed the address of a site',
  'project.release_restored': 'Made an earlier release live again',
  'project.auto_publish_enabled': 'Turned on automatic publishing',
  'project.auto_publish_disabled': 'Turned off automatic publishing',
  'part.added': 'Added an app',
  'part.archived': 'Archived an app',
  'part.restored': 'Restored an app',
  'part.renamed': 'Renamed an app',
  'part.copied': 'Copied an app',
  'page.deleted': 'Deleted a page',
  'page.restored': 'Recovered a deleted page',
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

export function titleOf(entry: ActivityEntry) {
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
      return eventTitle(entry);
  }
}

/** Says which page was deleted or recovered, for who can know of it. */
function eventTitle({ event, page }: KeptEvent) {
  if (!page) {
    return eventTitles[event];
  }

  return event === 'page.deleted'
    ? `Deleted the page “${page.name}”`
    : `Recovered the deleted page “${page.name}”`;
}

/** Who did it, and for whom. */
function whoOf(entry: ActivityEntry) {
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

export function detailOf(entry: ActivityEntry) {
  return [whoOf(entry), entry.kind === 'draft' ? changedIn(entry) : '']
    .filter(Boolean)
    .join(' · ');
}

const day = new Intl.DateTimeFormat('en', { dateStyle: 'full' });

/** Whether two entries are about one page, as others can have its name. */
function isSameThing(one: ActivityEntry, other: ActivityEntry) {
  return pageOf(one) === pageOf(other);
}

function pageOf(entry: ActivityEntry) {
  switch (entry.kind) {
    case 'page':
      return entry.pageId;
    case 'event':
      return entry.page?.id;
    default:
      return undefined;
  }
}

/** The entries of each day, with what was done again and again as one. */
export function activityDays(entries: readonly ActivityEntry[]) {
  const days: { title: string; runs: ActivityRun[] }[] = [];

  for (const entry of entries) {
    const title = day.format(entry.at);
    const today = days.at(-1)?.title === title ? days.at(-1)! : undefined;
    const runs = today?.runs ?? [];
    const run = {
      entry,
      from: revisionOf(entry),
      title: titleOf(entry),
      detail: detailOf(entry),
    };
    const last = runs.at(-1);

    if (!today) {
      days.push({ title, runs });
    }

    if (
      last &&
      entry.kind !== 'draft' &&
      last.title === run.title &&
      last.detail === run.detail &&
      isSameThing(last.entry, entry)
    ) {
      last.times += 1;
      last.from = run.from;
    } else {
      runs.push({ ...run, times: 1 });
    }
  }

  return days;
}
