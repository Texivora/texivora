import { useMutation } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { notify } from '../../../-utils/notify';
import {
  installPluginMutationOptions,
  type ProjectPlugin,
  removePluginMutationOptions,
} from '../../-utils/plugins';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Installs the plugin, or removes it when the project has it. */
export function PluginInstallButton({ plugin }: { plugin: ProjectPlugin }) {
  const { projectId } = projectRoute.useParams();
  const install = useMutation(installPluginMutationOptions(projectId));
  const remove = useMutation(removePluginMutationOptions(projectId));
  const { id, name, installation } = plugin;
  const pending = install.isPending || remove.isPending;

  function change() {
    if (installation) {
      remove.mutate(
        { data: { projectId, installationId: installation.id } },
        {
          onSuccess: () => notify.success(`${name} removed`),
          onError: (error) =>
            notify.error(`${name} not removed`, error.message),
        },
      );

      return;
    }

    install.mutate(
      { data: { projectId, pluginId: id } },
      {
        onSuccess: () => notify.success(`${name} installed`),
        onError: (error) =>
          notify.error(`${name} not installed`, error.message),
      },
    );
  }

  return (
    <Button
      size='sm'
      variant={installation ? 'outline' : 'default'}
      aria-label={`${installation ? 'Remove' : 'Install'} ${name}`}
      disabled={pending}
      className='cursor-pointer'
      onClick={change}
    >
      {pending && <Spinner />}
      {installation ? 'Remove' : 'Install'}
    </Button>
  );
}
