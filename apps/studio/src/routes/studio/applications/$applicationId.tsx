import { createFileRoute, Link } from '@tanstack/react-router';

import { useQuery } from '@tanstack/react-query';

import { ArrowUpRight, Settings2, Users } from 'lucide-react';

import { createResourceLayout } from '../-layout';

import { Button } from '@management-platform/ui/components/button';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@management-platform/ui/components/card';

import { Badge } from '@management-platform/ui/components/badge';

import { listApplications, listWorkspaces } from '../../../server/functions';

import { ApplicationForm } from '../-components/application-form';

import { SharingPanel } from './-components/sharing';

const ApplicationLayoutResource = createResourceLayout({ resource: 'applications', name: 'ApplicationLayoutResource' });
const ApplicationLayout = ApplicationLayoutResource.makeComposable({ name: 'ApplicationLayout' });

export const Route = createFileRoute('/studio/applications/$applicationId')({
  validateSearch: (search: Record<string, unknown>): { panel?: 'edit' | 'sharing' | undefined } => ({
    panel: search.panel === 'edit' || search.panel === 'sharing' ? search.panel : undefined,
  }),
  component: ApplicationPage,
});

function ApplicationPage() {
  const { user } = Route.useRouteContext();
  const { applicationId } = Route.useParams();
  const { panel } = Route.useSearch();
  const navigate = Route.useNavigate();
  const query = useQuery({ queryKey: ['applications', user.id], queryFn: () => listApplications() });
  const workspaces = useQuery({ queryKey: ['workspaces', user.id], queryFn: () => listWorkspaces() });
  const application = query.data?.find((item) => item.id === applicationId);
  const workspace = workspaces.data?.find((item) => item.id === application?.workspaceId);

  return (
    <ApplicationLayout>
      <ApplicationLayout.Header>
        <ApplicationLayout.Heading>
          <ApplicationLayout.Title>
            {query.isPending ? 'Application' : (application?.name ?? 'Application unavailable')}
          </ApplicationLayout.Title>
          <ApplicationLayout.Description>{application?.description || 'Application overview.'}</ApplicationLayout.Description>
        </ApplicationLayout.Heading>
        <ApplicationLayout.Actions>
          {application && workspace ? (
            <div className="flex gap-2">
              <Button variant="outline" asChild>
                <Link to="/studio/applications/$applicationId" params={{ applicationId }} search={{ panel: 'sharing' }}>
                  <Users />
                  Share application
                </Link>
              </Button>
              <Button asChild>
                <Link to="/studio/applications/$applicationId" params={{ applicationId }} search={{ panel: 'edit' }}>
                  <Settings2 />
                  Manage application
                </Link>
              </Button>
            </div>
          ) : application ? (
            <Badge variant="secondary">Application access only</Badge>
          ) : null}
        </ApplicationLayout.Actions>
      </ApplicationLayout.Header>
      <ApplicationLayout.Content>
        {query.isPending ? (
          <ApplicationLayoutResource.Loading />
        ) : query.isError ? (
          <ApplicationLayoutResource.Error>
            <Button variant="link" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </ApplicationLayoutResource.Error>
        ) : !application ? (
          <ApplicationLayoutResource.NotFound>
            <Button asChild variant="outline">
              <Link to="/studio/applications">View applications</Link>
            </Button>
          </ApplicationLayoutResource.NotFound>
        ) : workspace && panel === 'edit' ? (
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
          <Card className="max-w-2xl shadow-none">
            <CardHeader>
              <CardTitle>Application details</CardTitle>
              <CardDescription>{workspace ? workspace.name : 'Shared application'}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {application.externalUrl ? (
                <Button asChild variant="outline">
                  <a href={application.externalUrl} target="_blank" rel="noreferrer">
                    Open external application
                    <ArrowUpRight />
                  </a>
                </Button>
              ) : (
                <p className="text-sm text-muted-foreground">No external URL registered.</p>
              )}
              {workspace ? (
                <p>
                  <Button asChild variant="link" className="px-0">
                    <Link to="/studio/workspaces/$workspaceId" params={{ workspaceId: workspace.id }}>
                      Back to {workspace.name}
                    </Link>
                  </Button>
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">Your access is limited to this application.</p>
              )}
            </CardContent>
          </Card>
        )}
      </ApplicationLayout.Content>
    </ApplicationLayout>
  );
}
