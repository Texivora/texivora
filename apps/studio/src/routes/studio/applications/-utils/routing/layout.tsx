import { Button } from '@texivora/ui/components/button';
import { DropdownMenuItem } from '@texivora/ui/components/dropdown-menu';
import { Link } from '@tanstack/react-router';
import { defineResourceLayout } from '../../../-layout';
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

export const ApplicationsPage = createResourceLayout({
  resource: 'applications',
  name: 'ApplicationsPage',
  title: 'Applications',
  description: 'Your managed and shared applications.',
  actions: (
    <Button variant='outline' asChild>
      <Link to='/studio/workspaces'>Manage workspaces</Link>
    </Button>
  ),
  menu: (
    <DropdownMenuItem asChild>
      <Link to='/studio/applications' target='_blank' rel='noreferrer'>
        Open in new tab
      </Link>
    </DropdownMenuItem>
  ),
});
