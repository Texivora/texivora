import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { ApplicationSettings } from '../../-settings/applications';

const searchSchema = z.object({
  // The open tab of the icon picker.
  icon: z.enum(['favicon', 'upload', 'monogram']).optional().catch(undefined),
});

export const Route = createFileRoute(
  '/_studio/settings/applications/$applicationId',
)({ validateSearch: searchSchema, component: ApplicationSettings });
