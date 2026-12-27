import { type QueryClient, queryOptions } from '@tanstack/react-query';
import {
  createFileRoute,
  Outlet,
  redirect,
  retainSearchParams,
} from '@tanstack/react-router';
import { startingPoint } from '@texivora/kernel';
import { useLayoutEffect } from 'react';
import { z } from 'zod';
import { claimAccount, isOtherAccount } from '../../lib/account';
import { getSession } from '../../server/functions';
import { ProjectDialog } from './-components/projects/creation/dialog';
import { Feedback } from './-feedback/feedback';
import { feedbackQueryOptions } from './-feedback/query';
import { useEditorCode } from './-hooks/editor-code';
import { useMobileBuilder } from './-hooks/mobile-builder';
import { StudioShell } from './-layout';
import { loadSettings } from './-settings/load';
import { settingsSearchSchema } from './-settings/location';
import { appearanceQueryOptions } from './-utils/appearance';
import { notificationsQueryOptions } from './-utils/notifications';

const searchSchema = z.object({
  ...settingsSearchSchema.shape,
  createProject: z.literal(true).optional().catch(undefined),
  creationStep: z.enum(['workspace', 'details']).optional().catch(undefined),
  createWorkspace: z.literal(true).optional().catch(undefined),
  start: startingPoint.optional().catch(undefined),
  feedback: z.enum(['panel', 'review']).optional().catch(undefined),
  explorer: z.record(z.uuid(), z.string().max(200)).optional().catch(undefined),
  notificationProject: z.uuid().optional().catch(undefined),
  notificationWorkspace: z.uuid().optional().catch(undefined),
});

const sessionQueryOptions = queryOptions({
  queryKey: ['session'],
  queryFn: () => getSession(),
  staleTime: 30_000,
});

/**
 * Checks again who is signed in without holding up the screen. The server
 * checks every request itself, so this only stops showing an account that is
 * no longer signed in. A full page load then clears it from memory.
 */
async function recheckSession(queryClient: QueryClient, userId: string) {
  const user = await queryClient.fetchQuery(sessionQueryOptions);

  if (user?.id !== userId) {
    window.location.reload();
  }
}

export const Route = createFileRoute('/_studio')({
  validateSearch: searchSchema,
  // The panel stays open while moving between pages.
  search: {
    middlewares: [
      retainSearchParams([
        'feedback',
        'explorer',
        'notificationWorkspace',
        'notificationProject',
      ]),
    ],
  },
  head: () => ({ meta: [{ title: 'Texivora Studio' }] }),
  beforeLoad: async ({ context, location, preload }) => {
    const known = context.queryClient.getQueryData(
      sessionQueryOptions.queryKey,
    );
    const user =
      known ?? (await context.queryClient.query(sessionQueryOptions));

    if (!user) {
      // A full page load, so no account data stays in memory.
      throw redirect({ to: '/login', reloadDocument: true });
    }

    if (isOtherAccount(context.queryClient, user.id)) {
      throw redirect({ href: location.href, reloadDocument: true });
    }

    if (known && !preload) {
      // A failed check changes nothing; the next navigation tries again.
      recheckSession(context.queryClient, known.id).catch(() => undefined);
    }

    const notifications = notificationsQueryOptions(user.id);

    await Promise.all([
      // Studio refreshes the ones it has by itself.
      context.queryClient.getQueryData(notifications.queryKey) ??
        context.queryClient.prefetchQuery(notifications),
      context.queryClient.ensureQueryData(feedbackQueryOptions()),
      context.queryClient.ensureQueryData(appearanceQueryOptions),
    ]);

    return { user };
  },
  // The settings overlay sits over any page, so this layout loads what it
  // shows whenever the `settings` search param changes.
  loaderDeps: ({ search }) => ({ settings: search.settings }),
  loader: async ({ context, deps }) => ({
    settings: await loadSettings(context.queryClient, deps.settings),
  }),
  component: Studio,
});

function Studio() {
  const { user, queryClient } = Route.useRouteContext();
  const mobileBuilder = useMobileBuilder();
  useEditorCode();

  // Before the feedback tools read their notes.
  useLayoutEffect(
    () => claimAccount(queryClient, user.id),
    [queryClient, user.id],
  );

  return (
    <>
      <StudioShell>
        <Outlet />
        {/* Inside the shell, so a new project opens in its own tab. */}
        {!mobileBuilder && <ProjectDialog />}
      </StudioShell>
      {!mobileBuilder && (
        <>
          <Feedback />
        </>
      )}
    </>
  );
}
