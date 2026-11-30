import { createFileRoute } from '@tanstack/react-router';

import { ApplicationsPage } from './index/-components/page';

export const Route = createFileRoute('/_studio/')({ component: Applications });

function Applications() {
  const { user } = Route.useRouteContext();

  return <ApplicationsPage key={user.id} actorId={user.id} />;
}
