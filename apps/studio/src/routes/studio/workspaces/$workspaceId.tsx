import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { loadStudioData } from '../-utils/queries';
import { renderWorkspacesComponents } from '.';

const searchSchema = z.object({
  panel: z
    .enum(['edit', 'create-application', 'delete'])
    .optional()
    .catch(undefined),
});
const renderComponents = renderWorkspacesComponents.forResource('detail');
export const Route = createFileRoute('/studio/workspaces/$workspaceId')({
  validateSearch: searchSchema,
  staleTime: 0,
  gcTime: 0,
  loader: ({ context }) => loadStudioData(context.queryClient, context.user.id),
  ...renderComponents({ component: '*' }),
});
