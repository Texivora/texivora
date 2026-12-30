import { createFileRoute, Navigate } from '@tanstack/react-router';
import { home } from '@texivora/home-plugin';
import { componentsOf } from '@texivora/plugin-sdk-react';
import { loadViews } from '../../lib/plugins';
import { useIsPluginOn } from '../../lib/plugins-off';

const Home = componentsOf(home);

export const Route = createFileRoute('/_studio/')({
  loader: async () => {
    await loadViews(home);
  },
  component: StudioHome,
});

function StudioHome() {
  // Someone turned it off, as it was broken.
  return useIsPluginOn(home) ? (
    <Home.screen />
  ) : (
    <Navigate to='/projects' replace />
  );
}
