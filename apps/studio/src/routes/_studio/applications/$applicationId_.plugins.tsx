import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@texivora/ui/components/card';
import { ArrowLeft } from 'lucide-react';
import { ApplicationsLayout } from '../-layout';
import { pluginQueryOptions } from './-plugins/queries';
import { PluginUnavailable } from './-plugins/unavailable';

export const Route = createFileRoute(
  '/_studio/applications/$applicationId_/plugins',
)({
  loader: ({ context, params }) =>
    context.queryClient.query(pluginQueryOptions(params.applicationId)),
  staleTime: 0,
  errorComponent: PluginUnavailable,
  component: PluginsPage,
});

function PluginsPage() {
  const { applicationId } = Route.useParams();
  const query = useQuery({
    ...pluginQueryOptions(applicationId),
    initialData: Route.useLoaderData(),
  });

  if (query.isError) {
    return <PluginUnavailable />;
  }

  const { application, canManage, available, installed } = query.data;

  return (
    <ApplicationsLayout.Detail
      title='Plugins'
      description={application.name}
      actions={
        <Button variant='outline' asChild>
          <Link
            to='/applications/$applicationId'
            params={{ applicationId }}
            aria-label='Back to application'
          >
            <ArrowLeft />
            <span className='hidden sm:inline'>Back to application</span>
          </Link>
        </Button>
      }
    >
      <div className='space-y-8'>
        <section aria-labelledby='installed-plugins'>
          <h2 id='installed-plugins' className='mb-4 text-lg font-semibold'>
            Installed plugins
          </h2>
          {installed.length === 0 ? (
            <p className='text-muted-foreground'>
              No plugins installed in this application.
            </p>
          ) : (
            <div className='grid gap-4 md:grid-cols-2'>
              {installed.map((plugin) => (
                <Card key={plugin.id}>
                  <CardHeader>
                    <CardTitle>{plugin.name}</CardTitle>
                    <CardDescription>Version {plugin.version}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Badge
                      variant={
                        plugin.status === 'ready' ? 'secondary' : 'outline'
                      }
                    >
                      {plugin.status === 'ready'
                        ? 'Installed · Ready'
                        : plugin.status === 'disabled'
                          ? 'Disabled'
                          : plugin.status === 'unavailable'
                            ? 'Implementation unavailable'
                            : 'Read permission not granted'}
                    </Badge>
                  </CardContent>
                  {plugin.canRead && (
                    <CardFooter>
                      <Button asChild>
                        <Link
                          to='/applications/$applicationId/plugins/$installationId'
                          params={{ applicationId, installationId: plugin.id }}
                        >
                          Open {plugin.name}
                        </Link>
                      </Button>
                    </CardFooter>
                  )}
                </Card>
              ))}
            </div>
          )}
        </section>
        {canManage && (
          <section aria-labelledby='built-in-plugins'>
            <h2 id='built-in-plugins' className='mb-2 text-lg font-semibold'>
              Built-in plugins
            </h2>
            <p className='mb-4 text-sm text-muted-foreground'>
              Start with plugins built into Texivora.
            </p>
            <div className='grid gap-4 md:grid-cols-2'>
              {available.map((plugin) => (
                <Card key={plugin.pluginId}>
                  <CardHeader>
                    <CardTitle>{plugin.name}</CardTitle>
                    <CardDescription>{plugin.description}</CardDescription>
                  </CardHeader>
                  <CardContent className='text-sm text-muted-foreground'>
                    Version {plugin.version}
                  </CardContent>
                  <CardFooter>
                    {installed.some(
                      (item) => item.pluginId === plugin.pluginId,
                    ) ? (
                      <Badge variant='secondary'>Installed</Badge>
                    ) : (
                      <Button asChild>
                        <Link
                          to='/applications/$applicationId/plugins/install/$pluginId'
                          params={{ applicationId, pluginId: plugin.pluginId }}
                        >
                          Review {plugin.name}
                        </Link>
                      </Button>
                    )}
                  </CardFooter>
                </Card>
              ))}
            </div>
          </section>
        )}
      </div>
    </ApplicationsLayout.Detail>
  );
}
