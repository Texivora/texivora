import { queryOptions } from '@tanstack/react-query';
import { getFeedbackAccess } from '../../../server/functions';

export function feedbackQueryOptions() {
  return queryOptions({
    queryKey: ['feedback'],
    queryFn: () => getFeedbackAccess(),
    staleTime: Number.POSITIVE_INFINITY,
  });
}
