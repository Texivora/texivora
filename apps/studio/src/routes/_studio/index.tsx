import { createFileRoute } from '@tanstack/react-router';
import { home } from '@texivora/home-plugin';
import { componentsOf } from '@texivora/plugin-sdk-react';
import { loadViews } from '../../lib/plugins';

const Home = componentsOf(home);

export const Route = createFileRoute('/_studio/')({
  loader: async () => {
    await loadViews(home);
  },
  component: StudioHome,
});

function StudioHome() {
  return <Home.screen />;
}
