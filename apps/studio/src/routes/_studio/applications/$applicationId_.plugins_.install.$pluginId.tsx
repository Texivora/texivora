import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@texivora/ui/components/card';
import { ArrowLeft } from 'lucide-react';
import { installPlugin } from '../../../server/functions';
import { ApplicationsLayout } from '../-layout';
import { pluginQueryOptions } from './-plugins/queries';
import { PluginUnavailable } from './-plugins/unavailable';

export const Route = createFileRoute(
  '/_studio/applications/$applicationId_/plugins_/install/$pluginId',
)({
  loader: ({ context, params }) =>
    context.queryClient.query(pluginQueryOptions(params.applicationId)),
  staleTime: 0,
  errorComponent: PluginUnavailable,
  component: InstallPluginPage,
});

function InstallPluginPage() {
  const { applicationId, pluginId } = Route.useParams();
  const navigate = Route.useNavigate();
  const client = useQueryClient();
  const query = useQuery({
    ...pluginQueryOptions(applicationId),
    initialData: Route.useLoaderData(),
  });
  const plugin = query.data.available.find(
    (item) => item.pluginId === pluginId,
  );
  const existing = query.data.installed.find(
    (item) => item.pluginId === pluginId,
  );
  const install = useMutation({
    mutationFn: () => {
      if (!plugin) {
        throw new Error('This plugin is unavailable.');
      }

      return installPlugin({
        data: {
          applicationId,
          pluginId,
          version: plugin.version,
          artifactDigest: plugin.artifactDigest,
          permissions: { read: true, write: true },
        },
      });
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['plugins', applicationId] });
      await navigate({
        to: '/applications/$applicationId/plugins',
        params: { applicationId },
      });
    },
  });

  if (query.isError || !query.data.canManage || !plugin) {
    return <PluginUnavailable />;
  }

  return (
    <ApplicationsLayout.Detail
      title={`Install ${plugin.name}`}
      description={query.data.application.name}
      actions={
        <Button variant='outline' asChild>
          <Link
            to='/applications/$applicationId/plugins'
            params={{ applicationId }}
            aria-label='Back to plugins'
          >
            <ArrowLeft />
            <span className='hidden sm:inline'>Back to plugins</span>
          </Link>
        </Button>
      }
    >
      <Card className='max-w-2xl'>
        <CardHeader>
          <CardTitle>{plugin.name}</CardTitle>
          <p className='text-sm text-muted-foreground'>{plugin.description}</p>
        </CardHeader>
        <CardContent className='space-y-5'>
          <p>Version {plugin.version}</p>
          <section>
            <h2 className='mb-2 font-medium'>Requested permissions</h2>
            <ul className='space-y-2'>
              {Object.entries(plugin.permissions).map(
                ([permission, definition]) => (
                  <li key={permission}>
                    <span className='font-medium capitalize'>{permission}</span>{' '}
                    — {definition.description}
                  </li>
                ),
              )}
            </ul>
          </section>
          <p className='text-sm text-muted-foreground'>
            Installing grants these permissions in {query.data.application.name}
            . Application clients can read notes; only workspace owners can
            create and edit them.
          </p>
          {install.isError && (
            <p role='alert' className='text-sm text-destructive'>
              Installation failed. Your access or the available version may have
              changed. Try again.
            </p>
          )}
          {existing ? (
            <p role='status'>
              This plugin is already installed.{' '}
              <Link
                className='underline'
                to='/applications/$applicationId/plugins'
                params={{ applicationId }}
              >
                View installed plugins
              </Link>
            </p>
          ) : (
            <Button
              disabled={install.isPending}
              onClick={() => install.mutate()}
            >
              {install.isPending ? 'Installing…' : `Install ${plugin.name}`}
            </Button>
          )}
        </CardContent>
      </Card>
    </ApplicationsLayout.Detail>
  );
}
