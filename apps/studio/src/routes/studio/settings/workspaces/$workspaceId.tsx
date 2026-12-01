import { createFileRoute } from '@tanstack/react-router';
import { WorkspaceSettings } from '../../-settings/workspaces';

export const Route = createFileRoute(
  '/studio/settings/workspaces/$workspaceId',
)({ component: WorkspaceSettings });
