import {
  createFileRoute,
  Outlet,
  redirect,
  retainSearchParams,
} from '@tanstack/react-router';
import { z } from 'zod';
import { getFeedbackAccess, getSession } from '../server/functions';
import { UpdateNotice } from './_studio/-components/update-notice';
import { Feedback } from './_studio/-feedback/feedback';
import { StudioShell } from './_studio/-layout';

const searchSchema = z.object({
  feedback: z.enum(['panel', 'review']).optional().catch(undefined),
});

export const Route = createFileRoute('/_studio')({
  validateSearch: searchSchema,
  // The panel stays open while moving between pages.
  search: { middlewares: [retainSearchParams(['feedback'])] },
  head: () => ({ meta: [{ title: 'Texivora Studio' }] }),
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.query({
      queryKey: ['session'],
      queryFn: () => getSession(),
      staleTime: 30_000,
    });

    if (!user) {
      context.queryClient.removeQueries({ queryKey: ['session'] });

      throw redirect({ to: '/login' });
    }

    await context.queryClient.ensureQueryData({
      queryKey: ['feedback-access', user.id],
      queryFn: () => getFeedbackAccess(),
      staleTime: Number.POSITIVE_INFINITY,
    });

    return { user };
  },
  component: Studio,
});

function Studio() {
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
