import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { renderPage } from '../-page-config';
import { loadStudioData } from '../-utils/queries';

const searchSchema = z.object({
  editor: z.literal('new').optional().catch(undefined),
});

export const renderWorkspacesComponents = renderPage.forResource('workspaces');
export const Route = createFileRoute('/_studio/workspaces/')({
  validateSearch: searchSchema,
  staleTime: 0,
  gcTime: 0,
  loader: ({ context }) => loadStudioData(context.queryClient, context.user.id),
  ...renderWorkspacesComponents({ component: '*' }),
});
