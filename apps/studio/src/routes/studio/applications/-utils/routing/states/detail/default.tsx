import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@texivora/ui/components/card';
import { DropdownMenuItem } from '@texivora/ui/components/dropdown-menu';
import { ArrowUpRight, Settings2, Users } from 'lucide-react';
import { ApplicationForm } from '../../../../../-components/application-form';
import { ApplicationsLayout, createRenderState } from '../../../../../-layout';
import {
  applicationQueryOptions,
  workspaceQueryOptions,
} from '../../../../../-utils/queries';
import { SharingPanel } from '../../../../-components/sharing';
import { Badge } from '@texivora/ui/components/badge';

const route = getRouteApi('/studio/applications/$applicationId');
export const detailState = createRenderState({
  state: 'Detail',
  render: function ApplicationDetailPage() {
    const user = route.useRouteContext({
      select: ({ user }) => user,
    });
    const initialData = route.useLoaderData();
    const applicationId = route.useParams({
      select: ({ applicationId }) => applicationId,
    });
    const panel = route.useSearch({
      select: ({ panel }) => panel,
    });
    const navigate = route.useNavigate();
    const query = useQuery({
      ...applicationQueryOptions(user.id),
      initialData: initialData.applications,
    });
    const workspaces = useQuery({
      ...workspaceQueryOptions(user.id),
      initialData: initialData.workspaces,
    });
    const application = query.data?.find((item) => item.id === applicationId);
    const workspace = workspaces.data?.find(
      (item) => item.id === application?.workspaceId,
    );

    if (query.isPending) {
      return <ApplicationsLayout.DetailLoading />;
    }

    if (query.isError) {
      return (
        <ApplicationsLayout.DetailError onRetry={() => void query.refetch()} />
      );
    }

    if (!application) {
      return <ApplicationsLayout.DetailNotFound />;
    }

    return (
      <ApplicationsLayout.Detail
        title={application.name}
        description={application.description || 'Application overview.'}
        actions={
          application && workspace ? (
            <>
              <Button variant='outline' asChild>
                <Link
                  to='/studio/applications/$applicationId'
                  params={{ applicationId }}
                  search={{ panel: 'sharing' }}
                  aria-label='Share application'
                >
                  <Users />
                  <span className='hidden sm:inline'>Share application</span>
                </Link>
              </Button>
              <Button asChild>
                <Link
                  to='/studio/applications/$applicationId'
                  params={{ applicationId }}
                  search={{ panel: 'edit' }}
                  aria-label='Manage application'
                >
                  <Settings2 />
                  <span className='hidden sm:inline'>Manage application</span>
                </Link>
              </Button>
            </>
          ) : application ? (
            <Badge variant='secondary'>Application access only</Badge>
          ) : null
        }
        menu={
          application && workspace ? (
            <>
              <DropdownMenuItem asChild>
                <Link
                  to='/studio/workspaces/$workspaceId'
                  params={{ workspaceId: workspace.id }}
                >
                  View workspace
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link
                  to='/studio/applications/$applicationId'
                  params={{ applicationId }}
                  target='_blank'
                  rel='noreferrer'
                >
                  Open in new tab
                </Link>
              </DropdownMenuItem>
            </>
          ) : null
        }
      >
        {application ? (
          workspace && panel === 'edit' ? (
            <ApplicationForm
              key={application.id}
              actorId={user.id}
              workspaceId={application.workspaceId}
              application={application}
              onSaved={async () => {
                await navigate({ search: {} });
              }}
              onCancel={() => void navigate({ search: {} })}
            />
          ) : workspace && panel === 'sharing' ? (
            <SharingPanel
              key={application.id}
              applicationId={application.id}
              name={application.name}
              actorId={user.id}
              onClose={() => void navigate({ search: {} })}
            />
          ) : (
            <Card className='max-w-2xl shadow-none'>
              <CardHeader>
                <CardTitle>Application details</CardTitle>
                <CardDescription>
                  {workspace ? workspace.name : 'Shared application'}
                </CardDescription>
              </CardHeader>
              <CardContent className='space-y-5'>
                {application.externalUrl ? (
                  <Button asChild variant='outline'>
                    <a
                      href={application.externalUrl}
                      target='_blank'
                      rel='noreferrer'
                    >
                      Open external application
                      <ArrowUpRight />
                    </a>
                  </Button>
                ) : (
                  <p className='text-sm text-muted-foreground'>
                    No external URL registered.
                  </p>
                )}
                {workspace ? (
                  <p>
                    <Button asChild variant='link' className='px-0'>
                      <Link
                        to='/studio/workspaces/$workspaceId'
                        params={{ workspaceId: workspace.id }}
                      >
                        Back to {workspace.name}
                      </Link>
                    </Button>
                  </p>
                ) : (
                  <p className='text-sm text-muted-foreground'>
                    Your access is limited to this application.
                  </p>
                )}
              </CardContent>
            </Card>
          )
        ) : null}
      </ApplicationsLayout.Detail>
    );
  },
});
