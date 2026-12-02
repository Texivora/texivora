import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { loadStudioData } from '../-utils/queries';
import { renderApplicationsComponents } from '.';

const searchSchema = z.object({
  panel: z.literal('sharing').optional().catch(undefined),
});
const renderComponents = renderApplicationsComponents.forResource('detail');
export const Route = createFileRoute('/_studio/applications/$applicationId')({
  validateSearch: searchSchema,
  staleTime: 0,
  gcTime: 0,
  loader: ({ context }) => loadStudioData(context.queryClient, context.user.id),
  ...renderComponents({ component: '*' }),
});
