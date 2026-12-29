import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import type { ProjectPlugin } from '../../../-utils/plugins';
import { useInstallForWorkspace } from '../-hooks/plugin-changes';

/** Installs the plugin in every project, for the owner of the workspace. */
export function PluginWorkspaceInstallButton({
  plugin,
}: {
  plugin: ProjectPlugin;
}) {
  const { canInstall, isPending, install } = useInstallForWorkspace(plugin);

  if (!canInstall) {
    return null;
  }

  return (
    <Button
      size='sm'
      variant='outline'
      disabled={isPending}
      className='cursor-pointer'
      onClick={install}
    >
      {isPending && <Spinner />}
      Install in all projects
    </Button>
  );
}
