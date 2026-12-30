import { createFileRoute } from '@tanstack/react-router';
import { itemFilters } from '@texivora/kernel';
import { z } from 'zod';
import { loadStudioScreen } from '../../../../../plugins/screens';
import { querySearch } from '../../-utils/query-search';
import { renderProjectPane } from '../-layout';

const renderScreen = renderProjectPane.forResource('screens');

/** How the shown collection's items are viewed; it is named by the path. */
const dataSearch = z.object({
  ...querySearch.shape,
  queryDock: z.enum(['open', 'full']).optional().catch(undefined),
  /** Live data, for owners and designers, who see development data otherwise. */
  env: z.enum(['live']).optional().catch(undefined),
  /** The item open in its form, or `new` while one is being added. */
  item: z.string().max(100).optional().catch(undefined),
  /** The collection dialog: a new collection, or the shown one's fields. */
  fields: z.enum(['new', 'edit']).optional().catch(undefined),
  /** A search through the items' readable values. */
  q: z.string().max(200).optional().catch(undefined),
  /** Conditions the items shown meet, on their fields. */
  filters: itemFilters.optional().catch(undefined),
  /** The page of items shown, from 1. */
  page: z.number().int().min(1).max(1000).optional().catch(undefined),
  /** Items on a page. */
  rows: z
    .union([z.literal(25), z.literal(50), z.literal(100)])
    .optional()
    .catch(undefined),
  /** The column items are sorted by: a field's ID, `slug` or `updatedAt`. */
  sort: z.string().max(100).optional().catch(undefined),
  order: z.enum(['asc', 'desc']).optional().catch(undefined),
});

/**
 * The Data screen, which a plugin draws. It has a route of its own because it
 * has more addresses: `data/$collectionId` shows the items of that collection,
 * and `data` itself those of the first.
 */
export const Route = createFileRoute('/_studio/projects/$projectId/data')({
  validateSearch: dataSearch,
  staticData: { screen: 'data' },
  loader: async ({ context: { queryClient }, params: { projectId } }) => {
    await loadStudioScreen('data', { queryClient, projectId });
  },
  ...renderScreen({ component: '*' }),
});
