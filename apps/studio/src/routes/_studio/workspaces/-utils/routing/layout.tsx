import { Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { DropdownMenuItem } from '@texivora/ui/components/dropdown-menu';
import { Plus } from 'lucide-react';
import { defineResourceLayout } from '../../../-components/pages/layout';
import { NewTabLink } from '../../../-components/tabs/new-tab-link';
import { defaultState } from './states/default';
import { detailState } from './states/detail/default';
import { detailErrorState } from './states/detail/error';
import { detailLoadingState } from './states/detail/loading';
import { detailNotFoundState } from './states/detail/not-found';
import { errorState } from './states/error';
import { loadingState } from './states/loading';
import { notFoundState } from './states/not-found';

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...defaultState,
    ...loadingState,
    ...errorState,
    ...notFoundState,
    ...detailState,
    ...detailLoadingState,
    ...detailErrorState,
    ...detailNotFoundState,
  },
});

export const WorkspacesPage = createResourceLayout({
  resource: 'workspaces',
  name: 'WorkspacesPage',
  title: 'Workspaces',
  description: 'A focused home for each team, client or project.',
  actions: (
    <Button asChild>
      <Link to='/workspaces' search={{ editor: 'new' }}>
        <Plus />
        New workspace
      </Link>
    </Button>
  ),
  menu: (
    <DropdownMenuItem asChild>
      <NewTabLink href='/workspaces'>Open in new tab</NewTabLink>
    </DropdownMenuItem>
  ),
});
