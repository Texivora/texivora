import { createFileRoute } from '@tanstack/react-router';
import { itemFilters } from '@texivora/kernel';
import { z } from 'zod';
import { applicationQueryOptions } from '../../../-utils/queries';
import { collectionsQueryOptions } from '../../-utils/collections';
import { backendPart } from '../../-utils/parts';
import { querySearch } from '../../-utils/query-search';
import { renderProjectPane } from '../-layout';

const renderData = renderProjectPane.forResource('data');

/** How the shown collection's items are viewed; it is named by the path. */
const dataSearch = z.object({
  ...querySearch.shape,
  queryDock: z.enum(['open', 'full']).optional().catch(undefined),
  /** Development data, which only owners and designers see; live otherwise. */
  env: z.enum(['development']).optional().catch(undefined),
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
 * The collections of the project's Backend, and the items of the one at
 * `data/$collectionId`, or of the first at `data` itself.
 */
export const Route = createFileRoute('/_studio/projects/$projectId/data')({
  validateSearch: dataSearch,
  loader: async ({ context, params }) => {
    const projects = await context.queryClient.ensureQueryData(
      applicationQueryOptions(),
    );
    const project = projects.find((item) => item.id === params.projectId);
    const backend = project ? backendPart(project.parts) : undefined;

    if (backend) {
      await context.queryClient.ensureQueryData(
        collectionsQueryOptions(params.projectId, backend.id),
      );
    }
  },
  ...renderData({ component: '*' }),
});
