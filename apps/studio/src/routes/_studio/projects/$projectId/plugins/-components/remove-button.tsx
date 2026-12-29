import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import type { ComponentProps } from 'react';
import type { ProjectPlugin } from '../../../-utils/plugins';
import { useCanRemove } from '../-hooks/plugin-changes';

/** Removes the plugin from the project, or from all if the workspace has it. */
export function PluginRemoveButton({
  plugin,
  pending,
  ...props
}: ComponentProps<typeof Button> & {
  plugin: ProjectPlugin;
  pending: boolean;
}) {
  const canRemove = useCanRemove(plugin);
  const { name, installation } = plugin;

  if (!canRemove) {
    return null;
  }

  return (
    <Button
      size='sm'
      variant='outline'
      disabled={pending}
      className='cursor-pointer'
      {...(!installation?.forWorkspace && { 'aria-label': `Remove ${name}` })}
      {...props}
    >
      {pending && <Spinner />}
      {installation?.forWorkspace ? 'Remove from all projects' : 'Remove'}
    </Button>
  );
}
