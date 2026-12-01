import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { renderApplicationsComponents } from '.';
import {
  loadStudioData
} from '../-utils/queries';

const searchSchema = z.object({
  panel: z.enum(['edit', 'sharing']).optional().catch(undefined),
});
const renderComponents = renderApplicationsComponents.forResource('detail');
export const Route = createFileRoute('/studio/applications/$applicationId')({
  validateSearch: searchSchema,
  staleTime: 0,
  gcTime: 0,
  loader: ({ context }) => loadStudioData(context.queryClient, context.user.id),
  ...renderComponents({ component: '*' }),
});
