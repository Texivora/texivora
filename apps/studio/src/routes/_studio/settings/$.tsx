import { createFileRoute } from '@tanstack/react-router';
import { settingsSearchSchema } from '../-settings/location';
import { SettingsScreen } from '../-settings/screen';

export const Route = createFileRoute('/_studio/settings/$')({
  validateSearch: settingsSearchSchema,
  component: SettingsScreen,
});
