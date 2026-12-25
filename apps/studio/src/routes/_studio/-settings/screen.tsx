import { CatchNotFound } from '@tanstack/react-router';
import { useIsMobile } from '@texivora/ui/hooks/use-mobile';
import { AgentsSettings } from './agents';
import { AppearanceSettings } from './appearance';
import {
  ApplicationDetailSettings,
  ApplicationListSettings,
} from './applications';
import { KeybindingsSettings } from './keybindings';
import { ApplicationsSettingsLayout, WorkspacesSettingsLayout } from './layout';
import { SettingsHub } from './navigation';
import { NewApplication } from './new-application';
import { useLoadedSettings } from './use-settings';
import { WorkspaceDetailSettings, WorkspaceListSettings } from './workspaces';

/** A workspace or project that is gone or not yours to manage. */
function SettingsUnavailable() {
  const section = useLoadedSettings()?.scope?.section;

  if (section === 'applications') {
    return (
      <ApplicationsSettingsLayout
        title='Project unavailable'
        description='You need workspace owner access to manage this project.'
      />
    );
  }

  return (
    <WorkspacesSettingsLayout
      title='Workspace unavailable'
      description='This workspace is unavailable or you do not have access.'
    />
  );
}

function SettingsSection() {
  const scope = useLoadedSettings()?.scope;
  const isMobile = useIsMobile();

  if (scope?.isHub && isMobile) {
    return <SettingsHub />;
  }

  if (scope?.section === 'keybindings') {
    return <KeybindingsSettings />;
  }

  if (scope?.section === 'agents') {
    return <AgentsSettings />;
  }

  if (scope?.section === 'appearance') {
    return <AppearanceSettings />;
  }

  if (scope?.section === 'applications') {
    if (scope.isNew) {
      return <NewApplication />;
    }

    if (scope.applicationId) {
      return <ApplicationDetailSettings />;
    }

    return <ApplicationListSettings />;
  }

  if (scope?.workspaceId) {
    return <WorkspaceDetailSettings />;
  }

  return <WorkspaceListSettings />;
}

/** The open settings section, as the studio route loaded it. */
export function SettingsScreen() {
  const settings = useLoadedSettings();

  if (!settings?.scope) {
    return <div className='p-6'>Settings unavailable.</div>;
  }

  if (!settings.available) {
    return <SettingsUnavailable />;
  }

  return (
    // A project or workspace deleted elsewhere while its settings are open.
    <CatchNotFound fallback={() => <SettingsUnavailable />}>
      <SettingsSection />
    </CatchNotFound>
  );
}
