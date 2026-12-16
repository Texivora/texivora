import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { loadStudioData } from '../../-utils/queries';
import { creationSearch } from '../../-utils/starting-points';
import { renderWorkspacesComponents } from '..';

const searchSchema = creationSearch.extend({
  panel: z.enum(['create-project', 'delete']).optional().catch(undefined),
});
const renderComponents = renderWorkspacesComponents.forResource('detail');
export const Route = createFileRoute('/_studio/workspaces/$workspaceId')({
  validateSearch: searchSchema,
  staleTime: 0,
  gcTime: 0,
  loader: ({ context }) => loadStudioData(context.queryClient),
  ...renderComponents({ component: '*' }),
});
