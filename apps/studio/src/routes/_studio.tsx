import { queryOptions } from '@tanstack/react-query';
import {
  createFileRoute,
  Outlet,
  redirect,
  retainSearchParams,
} from '@tanstack/react-router';
import { useLayoutEffect } from 'react';
import { z } from 'zod';
import { claimAccount, isOtherAccount } from '../lib/account';
import { getSession } from '../server/functions';
import { UpdateNotice } from './_studio/-components/shell/update-notice';
import { Feedback } from './_studio/-feedback/feedback';
import { feedbackQueryOptions } from './_studio/-feedback/query';
import { StudioShell } from './_studio/-layout';
import { appearanceQueryOptions } from './_studio/-utils/appearance';

const searchSchema = z.object({
  feedback: z.enum(['panel', 'review']).optional().catch(undefined),
});

const sessionQueryOptions = queryOptions({
  queryKey: ['session'],
  queryFn: () => getSession(),
  staleTime: 30_000,
});

export const Route = createFileRoute('/_studio')({
  validateSearch: searchSchema,
  // The panel stays open while moving between pages.
  search: { middlewares: [retainSearchParams(['feedback'])] },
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
      context.queryClient.ensureQueryData(feedbackQueryOptions()),
      context.queryClient.ensureQueryData(appearanceQueryOptions),
    ]);

    return { user };
  },
  component: Studio,
});

function Studio() {
  const { user, queryClient } = Route.useRouteContext();

  // Before the feedback tools read their notes.
  useLayoutEffect(
    () => claimAccount(queryClient, user.id),
    [queryClient, user.id],
  );

  return (
    <>
      <StudioShell>
        <Outlet />
      </StudioShell>
      <Feedback />
      <UpdateNotice />
    </>
  );
}
