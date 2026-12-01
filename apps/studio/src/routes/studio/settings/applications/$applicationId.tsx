import { createFileRoute } from '@tanstack/react-router';
import { ApplicationSettings } from '../../-settings/applications';

export const Route = createFileRoute(
  '/studio/settings/applications/$applicationId',
)({ component: ApplicationSettings });
