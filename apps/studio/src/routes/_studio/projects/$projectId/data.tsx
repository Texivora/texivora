import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { applicationQueryOptions } from '../../-utils/queries';
import { collectionsQueryOptions } from '../-utils/collections';
import { backendPart } from '../-utils/parts';
import { renderProjectPane } from './-layout';

const renderData = renderProjectPane.forResource('data');

const dataSearch = z.object({
  /** The collection shown; the first one when absent. */
  collection: z.string().max(100).optional().catch(undefined),
  /** The item open in its form, or `new` while one is being added. */
  item: z.string().max(100).optional().catch(undefined),
  /** The collection dialog: a new collection, or the shown one's fields. */
  fields: z.enum(['new', 'edit']).optional().catch(undefined),
});

/** The collections of the project's Backend, and their items. */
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
