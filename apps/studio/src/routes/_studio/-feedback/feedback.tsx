import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { feedbackQueryOptions } from './query';

const FeedbackTools = lazy(() => import('./tools'));

/** Loads the tools only with access; the server checks again on every send. */
export function Feedback() {
  const { data } = useQuery(feedbackQueryOptions());

  if (!data?.isAllowed) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <FeedbackTools />
    </Suspense>
  );
}
