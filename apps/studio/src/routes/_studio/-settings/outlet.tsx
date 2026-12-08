import { useLocation } from '@tanstack/react-router';
import { SettingsShell } from './layout';
import { SettingsScreen } from './screen';

export function SettingsOutlet() {
  const settings = useLocation({
    select: (location) => location.search.settings,
  });

  return (
    <SettingsShell>
      {settings !== undefined && <SettingsScreen />}
    </SettingsShell>
  );
}
