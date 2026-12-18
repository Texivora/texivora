import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { previewQuery } from '../../../../server/functions';

/** What a query returns on development data, or why it cannot run. */
export type QueryPreview = Awaited<ReturnType<typeof previewQuery>>;
export type ReadyPreview = Extract<QueryPreview, { status: 'ready' }>;

/** A query to try, the values of its parameters and its steps' queries. */
export type QueryPreviewRequest = {
  query: string;
  parameters: Record<string, string>;
  steps: string[];
};

/** The most steps the server counts rows for. */
export const countedSteps = 12;

export function queryPreviewOptions(
  projectId: string,
  partId: string,
  request: QueryPreviewRequest,
) {
  return queryOptions({
    queryKey: ['query-preview', projectId, partId, request],
    queryFn: () => previewQuery({ data: { projectId, partId, ...request } }),
    // The last rows stay while the next ones load.
    placeholderData: keepPreviousData,
  });
}
