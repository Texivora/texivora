import { useMutation } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@texivora/ui/components/alert';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import { TriangleAlert, X } from 'lucide-react';
import { useProjectPermission } from '../../-hooks/project-access';
import {
  type ProjectPlugin,
  removePluginMutationOptions,
} from '../../-utils/plugins';
import { PluginInstallButton } from './install-button';
import { PluginInstallState } from './install-state';
import { PluginRemoveButton } from './remove-button';
import { PluginPage } from './renderer';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Everything about one plugin, with the way to install or remove it. */
export function PluginDetail({ plugin }: { plugin: ProjectPlugin }) {
  const { projectId } = projectRoute.useParams();
  const canDesign = useProjectPermission('design');
  const remove = useMutation(removePluginMutationOptions(projectId));
  const { name, description, category, version, installation } = plugin;

  return (
    <article
      aria-label={name}
      className='mx-auto flex w-full max-w-4xl flex-col gap-6 p-6'
    >
      <header className='flex flex-wrap items-start gap-3'>
        <div className='min-w-0 flex-1 space-y-1'>
          <h2 className='flex items-center gap-2 text-xl font-semibold'>
            {name}
            <Badge variant='outline'>{category}</Badge>
            {installation && <Badge variant='secondary'>Installed</Badge>}
          </h2>
          <p className='text-sm text-muted-foreground'>{description}</p>
          <p className='text-xs text-muted-foreground'>
            Version {installation?.version ?? version}
          </p>
        </div>
        {canDesign && !installation && <PluginInstallButton plugin={plugin} />}
        {canDesign && installation && (
          <PluginRemoveButton
            name={name}
            pending={remove.isPending}
            onClick={() =>
              remove.mutate({
                data: { projectId, installationId: installation.id },
              })
            }
          />
        )}
        <Button asChild size='icon-sm' variant='ghost'>
          <Link
            from='/projects/$projectId/plugins'
            to='/projects/$projectId/plugins'
            params={{ projectId }}
            search={(previous) => previous}
            aria-label='Close plugin'
          >
            <X />
          </Link>
        </Button>
      </header>
      <PluginInstallState plugin={plugin} />
      {remove.isError && (
        <Alert variant='destructive'>
          <TriangleAlert />
          <AlertTitle>{name} was not removed</AlertTitle>
          <AlertDescription>{remove.error.message}</AlertDescription>
        </Alert>
      )}
      <PluginPage plugin={plugin} />
    </article>
  );
}
