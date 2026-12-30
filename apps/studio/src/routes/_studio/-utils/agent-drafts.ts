import {
  type QueryClient,
  queryOptions,
  useQuery,
} from '@tanstack/react-query';
import {
  type LinkOptions,
  linkOptions,
  useRouteContext,
} from '@tanstack/react-router';
import { themeChanges } from '@texivora/theme-import/proposal';
import {
  discardAppDraft,
  discardThemeProposal,
  readThemeProposal,
} from '../../../server/functions';
import { appDraftsQueryOptions } from '../projects/-utils/app-drafts';
import {
  type DraftNotification,
  type Notifications,
  notificationsQueryOptions,
} from './notifications';

export function draftsIn(notifications: Notifications) {
  return notifications.filter((item) => item.kind === 'draft');
}

/** What agents made in this project, the newest first. */
export function useProjectDrafts(projectId: string) {
  const { user } = useRouteContext({ from: '/_studio' });
  const { data = [] } = useQuery({
    ...notificationsQueryOptions(user.id),
    select: (notifications) =>
      draftsIn(notifications).filter((draft) => draft.projectId === projectId),
  });

  return data;
}

/** What agents proposed for this project's theme, the newest first. */
export function useThemeProposals(projectId: string) {
  return useProjectDrafts(projectId).filter(({ change }) => change === 'theme');
}

/** What an agent did, such as “Codex proposed a theme”. */
export function draftTitle({
  agent,
  change,
  name,
  working,
}: DraftNotification) {
  if (change === 'theme') {
    return `${agent} proposed theme changes`;
  }

  if (change === 'edits') {
    return working
      ? `${agent} is changing ${name}`
      : `${agent} changed ${name}`;
  }

  return working ? `${agent} is building ${name}` : `${agent} built ${name}`;
}

/** Where someone looks at what an agent made. */
export function draftLink({
  id,
  projectId,
  change,
}: Pick<DraftNotification, 'id' | 'projectId' | 'change'>): LinkOptions {
  return change === 'theme'
    ? linkOptions({
        to: '/projects/$projectId/$screen',
        params: { projectId, screen: 'theme' },
        search: { proposal: id },
      })
    : linkOptions({
        to: '/projects/$projectId/drafts/$draftId',
        params: { projectId, draftId: id },
      });
}

/** The changes of a proposed theme. It never changes once it is proposed. */
export function themeChangesQueryOptions(projectId: string, id: string) {
  return queryOptions({
    queryKey: ['theme-changes', projectId, id],
    queryFn: async () =>
      themeChanges(await readThemeProposal({ data: { projectId, id } })),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
}

/** What a draft is, in a sentence about discarding it. */
export function draftSubject({ change, name }: DiscardedDraft) {
  switch (change) {
    case 'theme':
      return 'theme changes';
    case 'edits':
      return `changes to ${name}`;
    default:
      return name;
  }
}

/** What has to be known of a draft to discard it. */
export type DiscardedDraft = Pick<
  DraftNotification,
  'id' | 'projectId' | 'change' | 'name' | 'agent'
>;

/** Deletes what an agent made, and takes it off every list. */
export async function discardDraft(
  { id, projectId, change }: DiscardedDraft,
  client: QueryClient,
) {
  await (change === 'theme'
    ? discardThemeProposal({ data: { projectId, id } })
    : discardAppDraft({ data: { projectId, draftId: id } }));
  await Promise.all([
    client.invalidateQueries({ queryKey: ['notifications'] }),
    client.invalidateQueries({
      ...appDraftsQueryOptions(projectId),
      exact: true,
    }),
  ]);
}
