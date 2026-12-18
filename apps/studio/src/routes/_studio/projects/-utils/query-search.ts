import { z } from 'zod';

/**
 * How a query editor is viewed, on the Data screen's query and on each
 * variable's: the query itself is a draft, never in the address.
 */
export const querySearch = z.object({
  /** The SQL tab instead of the flow chart. */
  tab: z.enum(['sql']).optional().catch(undefined),
  /** The step whose rows the results show, by its ID in the flow. */
  step: z.string().max(40).optional().catch(undefined),
  /** Apply live edits off: results change only when the query is applied. */
  apply: z.enum(['manual']).optional().catch(undefined),
});

export type QuerySearch = z.infer<typeof querySearch>;
