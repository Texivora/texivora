import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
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
import { WorkspaceAvatar } from '../../../../-components/workspace-avatar';
import { createRenderState, WorkspacesLayout } from '../../../../-layout';
import { workspaceQueryOptions } from '../../../../-utils/queries';
import { WorkspaceForm } from '../../../-components/form';

const route = getRouteApi('/studio/workspaces/');
export const defaultState = createRenderState({
  state: 'default',
  render: function WorkspacesPage() {
    const user = route.useRouteContext({
      select: ({ user }) => user,
    });
    const initialWorkspaces = route.useLoaderData({
      select: ({ workspaces }) => workspaces,
    });
    const editor = route.useSearch({
      select: ({ editor }) => editor,
    });
    const navigate = route.useNavigate();
    const query = useQuery({
      ...workspaceQueryOptions(user.id),
      initialData: initialWorkspaces,
    });

    if (editor !== 'new' && query.isPending) {
      return <WorkspacesLayout.Loading />;
    }

    if (editor !== 'new' && query.isError) {
      return <WorkspacesLayout.Error onRetry={() => void query.refetch()} />;
    }

    return (
      <WorkspacesLayout>
        {editor === 'new' ? (
          <WorkspaceForm
            actorId={user.id}
            onSaved={async (workspaceId) => {
              await navigate({
                to: '/studio/workspaces/$workspaceId',
                params: { workspaceId },
              });
            }}
            onCancel={() => void navigate({ search: {} })}
          />
        ) : query.data?.length ? (
          <div className='grid gap-5 sm:grid-cols-2 xl:grid-cols-3'>
            {query.data.map((workspace) => (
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
                  <Button
                    variant='ghost'
                    className='w-full justify-between'
                    asChild
                  >
                    <Link
                      to='/studio/workspaces/$workspaceId'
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
        ) : (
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
        )}
      </WorkspacesLayout>
    );
  },
});
