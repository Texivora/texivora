import { z } from 'zod';
import { valuePlace } from './element-places';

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

/** The value of an element that the dock sets up, and which plugin gives it. */
export const dockedValue = z.object({
  element: z.string().max(200),
  /**
   * The name that the element's plugin gave it. In a text it says which of
   * the values from plugins it is, counted from 0.
   */
  field: z.string().max(100),
  /** Where it is in an element that no plugin draws. */
  place: valuePlace.optional(),
  source: z.string().max(300),
});

export type DockedValue = z.infer<typeof dockedValue>;
