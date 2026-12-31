import { createFileRoute, Navigate } from '@tanstack/react-router';
import { home } from '@texivora/home-plugin';
import { loadViews } from '../../lib/plugins';
import { PluginPart } from './-components/plugins/plugin-part';

export const Route = createFileRoute('/_studio/')({
  loader: async () => {
    await loadViews(home);
  },
  component: StudioHome,
});

function StudioHome() {
  return (
    <PluginPart
      plugin={home}
      name='screen'
      otherwise={<Navigate to='/projects' replace />}
    />
  );
}
