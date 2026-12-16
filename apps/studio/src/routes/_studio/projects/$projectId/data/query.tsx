import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

/** How the query editor is viewed; its query is the project's draft. */
const querySearch = z.object({
  /** The SQL tab instead of the flow chart. */
  tab: z.enum(['sql']).optional().catch(undefined),
  /** The step whose rows the results show, by its ID in the flow. */
  step: z.string().max(40).optional().catch(undefined),
  /** Apply live edits off: results change only when the query is applied. */
  apply: z.enum(['manual']).optional().catch(undefined),
});

/**
 * The query editor on the Data screen, trying a query on development data.
 * The parent route renders it beside the collections.
 */
export const Route = createFileRoute('/_studio/projects/$projectId/data/query')(
  { validateSearch: querySearch },
);
