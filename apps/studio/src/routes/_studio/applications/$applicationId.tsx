import { createFileRoute, redirect } from '@tanstack/react-router';
import { z } from 'zod';

const searchSchema = z.object({
  panel: z.literal('sharing').optional().catch(undefined),
});

export const Route = createFileRoute('/_studio/applications/$applicationId')({
  validateSearch: searchSchema,
  beforeLoad: ({ params, search }) => {
    throw redirect({
      to: '/projects/$projectId',
      params: { projectId: params.applicationId },
      search,
      replace: true,
    });
  },
});
