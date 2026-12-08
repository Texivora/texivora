import { createFileRoute } from '@tanstack/react-router';
import { SettingsShell } from '../-settings/layout';
import { settingsSearchSchema } from '../-settings/location';
import { SettingsScreen } from '../-settings/screen';
import { loadStudioData } from '../-utils/queries';

export const Route = createFileRoute('/_studio/projects/$projectId/settings/$')(
  {
    validateSearch: settingsSearchSchema,
    loader: ({ context }) => loadStudioData(context.queryClient),
    component: Settings,
  },
);

function Settings() {
  return (
    <>
      <SettingsShell>
        <SettingsScreen />
      </SettingsShell>
    </>
  );
}
