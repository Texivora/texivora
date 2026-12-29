import { createFileRoute, redirect } from '@tanstack/react-router';
import { allowsActions, draftActions } from '@texivora/kernel';
import { z } from 'zod';
import { loadStudioData } from '../../../-utils/queries';
import { renderProjectPane } from '../-layout';

const draftSearch = z.object({
  /** The file of the page to look at. */
  page: z
    .string()
    .regex(/^[a-z0-9/_.-]{1,200}$/)
    .optional()
    .catch(undefined),
  /** The changed page or component to look at, unless a link led elsewhere. */
  change: z.uuid().optional().catch(undefined),
  /** Shows the app without the changes. */
  version: z.literal('before').optional().catch(undefined),
  /** The changes that are not accepted. */
  without: z.array(z.uuid()).max(400).optional().catch(undefined),
});

const renderDraft = renderProjectPane.forResource('drafts');

export const Route = createFileRoute(
  '/_studio/projects/$projectId/drafts/$draftId',
)({
  validateSearch: draftSearch,
  loader: async ({ context: { queryClient }, params }) => {
    const { projectId } = params;
    const { applications } = await loadStudioData(queryClient);
    const project = applications.find(({ id }) => id === projectId);

    // Only someone who designs in the project has drafts there.
    if (project && !allowsActions(project.actions, draftActions)) {
      throw redirect({
        to: '/projects/$projectId',
        params: { projectId },
        replace: true,
      });
    }
  },
  ...renderDraft({ component: '*' }),
});
