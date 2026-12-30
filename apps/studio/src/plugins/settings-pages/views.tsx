import { CatchNotFound } from '@tanstack/react-router';
import { defineViews, HostContent } from '@texivora/plugin-sdk-react';
import type { ReactElement, ReactNode } from 'react';
import { AgentsSettings } from '../../routes/_studio/-settings/agents';
import { AppearanceSettings } from '../../routes/_studio/-settings/appearance';
import {
  ApplicationDetailSettings,
  ApplicationListSettings,
} from '../../routes/_studio/-settings/applications';
import { SettingsHeading } from '../../routes/_studio/-settings/heading';
import { KeybindingsSettings } from '../../routes/_studio/-settings/keybindings';
import { NewApplication } from '../../routes/_studio/-settings/new-application';
import { useLoadedSettings } from '../../routes/_studio/-settings/use-settings';
import {
  WorkspaceDetailSettings,
  WorkspaceListSettings,
} from '../../routes/_studio/-settings/workspaces';
import { settingsPages } from './index';

/**
 * Around a page that has more pages in it. The one that it shows may not be
 * someone's to manage, or be deleted elsewhere while it is open.
 */
function Available({
  unavailable,
  children,
}: {
  unavailable: ReactElement;
  children: ReactNode;
}) {
  if (!useLoadedSettings()?.available) {
    return unavailable;
  }

  return (
    <HostContent>
      <CatchNotFound fallback={() => unavailable}>{children}</CatchNotFound>
    </HostContent>
  );
}

function shownProject(
  scope: NonNullable<ReturnType<typeof useLoadedSettings>>['scope'],
) {
  if (scope?.isNew) {
    return <NewApplication />;
  }

  return scope?.applicationId ? (
    <ApplicationDetailSettings />
  ) : (
    <ApplicationListSettings />
  );
}

function Projects() {
  const settings = useLoadedSettings();

  return (
    <Available
      unavailable={
        <SettingsHeading
          title='Project unavailable'
          description='You need workspace owner access to manage this project.'
        />
      }
    >
      {shownProject(settings?.scope)}
    </Available>
  );
}

function Workspaces() {
  const settings = useLoadedSettings();

  return (
    <Available
      unavailable={
        <SettingsHeading
          title='Workspace unavailable'
          description='This workspace is unavailable or you do not have access.'
        />
      }
    >
      {settings?.scope?.workspaceId ? (
        <WorkspaceDetailSettings />
      ) : (
        <WorkspaceListSettings />
      )}
    </Available>
  );
}

export const views = defineViews(settingsPages, {
  agents: AgentsSettings,
  appearance: AppearanceSettings,
  keyboardShortcuts: KeybindingsSettings,
  projects: Projects,
  workspaces: Workspaces,
});
