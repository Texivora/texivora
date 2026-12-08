import { createFileRoute } from '@tanstack/react-router';
import { SettingsShell } from '../-settings/layout';
import { settingsSearchSchema } from '../-settings/location';
import { SettingsScreen } from '../-settings/screen';
import { loadStudioData } from '../-utils/queries';
import { WorkspacesPage } from './-utils/routing/layout';

export const Route = createFileRoute('/_studio/workspaces/settings/$')({
  validateSearch: settingsSearchSchema,
  loader: ({ context }) => loadStudioData(context.queryClient),
  component: Settings,
});

function Settings() {
  return (
    <>
      <WorkspacesPage />
      <SettingsShell>
        <SettingsScreen />
      </SettingsShell>
    </>
  );
}
