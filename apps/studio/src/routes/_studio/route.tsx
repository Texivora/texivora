import { queryOptions } from '@tanstack/react-query';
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
  beforeLoad: async ({ context, location }) => {
    const user = await context.queryClient.query(sessionQueryOptions);

    if (!user) {
      // A full page load, so no account data stays in memory.
      throw redirect({ to: '/login', reloadDocument: true });
    }

    if (isOtherAccount(context.queryClient, user.id)) {
      throw redirect({ href: location.href, reloadDocument: true });
    }

    await Promise.all([
      context.queryClient.ensureQueryData(notificationsQueryOptions(user.id)),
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
