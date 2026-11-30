import { createFileRoute } from '@tanstack/react-router';

import { WorkspacesPage } from './workspaces/-components/page';

export const Route = createFileRoute('/_studio/workspaces')({ component: Workspaces });

function Workspaces() {
  const { user } = Route.useRouteContext();

  return <WorkspacesPage key={user.id} actorId={user.id} />;
}
