import { useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@texivora/ui/components/card';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@texivora/ui/components/empty';
import { ArrowUpRight } from 'lucide-react';
import { WorkspaceAvatar } from '../../../../-components/navigation/workspace-avatar';
import { layoutRenderState } from '../../../../-layout';
import { workspaceQueryOptions } from '../../../../-utils/queries';
import { WorkspaceEditorDialog } from '../../../-components/editor-dialog';

/** Your workspaces as cards, or where to start while there are none. */
function WorkspaceGrid() {
  const { data: workspaces } = useSuspenseQuery(workspaceQueryOptions());

  if (workspaces.length === 0) {
    return (
      <Empty className='border bg-card'>
        <EmptyHeader>
          <EmptyTitle>
            <h2>Start with a workspace</h2>
          </EmptyTitle>
          <EmptyDescription>
            Create a home for your applications and client projects.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className='grid gap-5 sm:grid-cols-2 xl:grid-cols-3'>
      {workspaces.map((workspace) => (
        <Card role='article' key={workspace.id} className='shadow-none'>
          <CardHeader>
            <WorkspaceAvatar
              name={workspace.name}
              imageUrl={workspace.imageUrl}
              className='mb-4 size-12 rounded-xl'
            />
            <CardTitle>
              <h2>{workspace.name}</h2>
            </CardTitle>
            <CardDescription>
              Applications and client collaboration.
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <Button variant='ghost' className='w-full justify-between' asChild>
              <Link
                to='/workspaces/$workspaceId'
                params={{ workspaceId: workspace.id }}
              >
                Open workspace
                <ArrowUpRight className='size-4' />
              </Link>
            </Button>
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}

export const defaultState = layoutRenderState.createRenderState({
  state: 'default',
  render: function WorkspacesPage(props, { composables }) {
    return (
      <composables.Ref {...props}>
        <WorkspaceEditorDialog />
        <WorkspaceGrid />
      </composables.Ref>
    );
  },
});
