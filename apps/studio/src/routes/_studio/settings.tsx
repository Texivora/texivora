import { createFileRoute, Outlet } from '@tanstack/react-router';
import { useStudioTabs } from './-components/tabs/state';
import { SettingsShell } from './-settings/layout';
import { settingsSearchSchema } from './-settings/location';
import { loadStudioData } from './-utils/queries';
import { StudioHome } from './index';
import { Projects } from './projects';

export const Route = createFileRoute('/_studio/settings')({
  validateSearch: settingsSearchSchema,
  loader: ({ context }) => loadStudioData(context.queryClient),
  component: Settings,
});

function Settings() {
  const tabs = useStudioTabs();

  return (
    <>
      {tabs.tabs.length ? <Projects /> : <StudioHome />}
      <SettingsShell>
        <Outlet />
      </SettingsShell>
    </>
  );
}
