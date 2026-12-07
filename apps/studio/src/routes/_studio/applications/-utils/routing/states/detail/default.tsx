import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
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
import { ApplicationDialog } from '../../../../../-components/application-dialog';
import { ApplicationIcon } from '../../../../../-components/application-icon';
import { ApplicationsLayout, createRenderState } from '../../../../../-layout';
import {
  applicationQueryOptions,
  workspaceQueryOptions,
} from '../../../../../-utils/queries';
import { SharingDialog } from '../../../../-components/sharing-dialog';

const route = getRouteApi('/_studio/applications/$applicationId');
export const detailState = createRenderState({
  state: 'Detail',
  render: function ApplicationDetailPage() {
    const initialData = route.useLoaderData();
    const applicationId = route.useParams({
      select: ({ applicationId }) => applicationId,
    });
    const query = useQuery({
      ...applicationQueryOptions(),
      initialData: initialData.applications,
    });
    const workspaces = useQuery({
      ...workspaceQueryOptions(),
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
        title={
          <span className='flex min-w-0 items-center gap-2'>
            <ApplicationIcon
              name={application.name}
              url={application.icon.url}
              monogramColor={application.icon.monogramColor}
              className='size-6 text-[0.625rem]'
            />
            <span className='truncate'>{application.name}</span>
          </span>
        }
        description={application.description || 'Application overview.'}
        actions={
          workspace ? (
            <>
              <Button variant='outline' asChild>
                <Link
                  to='/applications/$applicationId'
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
                  to='/settings/applications/$applicationId'
                  params={{ applicationId }}
                  aria-label='Manage application'
                >
                  <Settings2 />
                  <span className='hidden sm:inline'>Manage application</span>
                </Link>
              </Button>
            </>
          ) : (
            <Badge variant='secondary'>Application access only</Badge>
          )
        }
        menu={
          workspace ? (
            <>
              <DropdownMenuItem asChild>
                <Link
                  to='/workspaces/$workspaceId'
                  params={{ workspaceId: workspace.id }}
                >
                  View workspace
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link
                  to='/applications/$applicationId'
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
        <ApplicationDialog />
        <SharingDialog />
        <div className='mb-6'>
          <Button variant='outline' asChild>
            <Link
              to='/applications/$applicationId/plugins'
              params={{ applicationId }}
            >
              Plugins
            </Link>
          </Button>
        </div>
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
                    to='/workspaces/$workspaceId'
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
      </ApplicationsLayout.Detail>
    );
  },
});
