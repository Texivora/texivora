import { createFileRoute, Outlet } from '@tanstack/react-router';
import { SettingsShell } from './-settings/layout';
import { settingsSearchSchema } from './-settings/location';
import { loadStudioData } from './-utils/queries';
import { Projects } from './projects';

export const Route = createFileRoute('/_studio/settings')({
  validateSearch: settingsSearchSchema,
  loader: ({ context }) => loadStudioData(context.queryClient),
  component: Settings,
});

function Settings() {
  return (
    <>
      <Projects />
      <SettingsShell>
        <Outlet />
      </SettingsShell>
    </>
  );
}
