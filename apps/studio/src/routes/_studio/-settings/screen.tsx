import { useIsMobile } from '@texivora/ui/hooks/use-mobile';
import { AppearanceSettings } from '../settings/appearance';
import { NewApplication } from '../settings/applications/new';
import { ApplicationSettings } from './applications';
import { KeybindingsSettings } from './keybindings';
import { SettingsHub } from './navigation';
import { useSettings } from './use-settings';
import { WorkspaceSettings } from './workspaces';

export function SettingsScreen() {
  const { scope, isHub, section, isNew } = useSettings();
  const isMobile = useIsMobile();

  if (!scope) {
    return <div className='p-6'>Settings unavailable.</div>;
  }

  if (isHub && isMobile) {
    return <SettingsHub />;
  }

  if (section === 'keybindings') {
    return <KeybindingsSettings />;
  }

  if (section === 'appearance') {
    return <AppearanceSettings />;
  }

  if (section === 'applications') {
    return isNew ? <NewApplication /> : <ApplicationSettings />;
  }

  return <WorkspaceSettings />;
}
