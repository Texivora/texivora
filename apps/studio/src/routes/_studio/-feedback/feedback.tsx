import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';
import { getFeedbackAccess } from '../../../server/functions';

const FeedbackTools = lazy(() => import('./tools'));

/** Loads the tools only for the owner; the server checks again on every send. */
export function Feedback() {
  const { user } = useRouteContext({ from: '/_studio' });
  const { data } = useQuery({
    queryKey: ['feedback-access', user.id],
    queryFn: () => getFeedbackAccess(),
    staleTime: Number.POSITIVE_INFINITY,
  });

  if (!data?.isAllowed) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <FeedbackTools />
    </Suspense>
  );
}
