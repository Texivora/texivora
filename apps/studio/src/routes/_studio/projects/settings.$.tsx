import { createFileRoute } from '@tanstack/react-router';
import { SettingsShell } from '../-settings/layout';
import { settingsSearchSchema } from '../-settings/location';
import { SettingsScreen } from '../-settings/screen';
import { loadStudioData } from '../-utils/queries';
import { Projects } from '.';

export const Route = createFileRoute('/_studio/projects/settings/$')({
  validateSearch: settingsSearchSchema,
  loader: ({ context }) => loadStudioData(context.queryClient),
  component: Settings,
});

function Settings() {
  return (
    <>
      <Projects />
      <SettingsShell>
        <SettingsScreen />
      </SettingsShell>
    </>
  );
}
