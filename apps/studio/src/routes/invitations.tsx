import { createFileRoute } from '@tanstack/react-router';

import { getSession } from '../server/functions';

import { InvitationPage } from './invitations/-components/page';

export const Route = createFileRoute('/invitations')({ loader: () => getSession(), component: InvitationPage });
