import {
  ActionRow,
  ActionRowDescription,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import { PluginView, useContributions } from '@texivora/plugin-sdk-react';
import {
  SettingsGroup,
  SettingsSection,
  SettingsTitle,
} from '@texivora/ui/components/settings';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { workspace } from '@texivora/workspace-plugin';

/** A section while its plugin loads. What is in it is up to the plugin. */
function SectionSkeleton() {
  return (
    <SettingsGroup aria-hidden='true'>
      {['w-20', 'w-14', 'w-16'].map((width) => (
        <ActionRow key={width}>
          <ActionRowTitle>
            <Skeleton className={`my-0.75 h-3.5 ${width}`} />
          </ActionRowTitle>
          <ActionRowDescription>
            <Skeleton className='my-0.5 h-3 w-56 max-w-full' />
          </ActionRowDescription>
        </ActionRow>
      ))}
    </SettingsGroup>
  );
}

/**
 * The sections that plugins add to the settings of a workspace. Needs
 * `WorkspacePlugins`.
 */
export function WorkspacePluginSettings({
  workspaceId,
}: {
  workspaceId: string;
}) {
  return useContributions(workspace, 'settings').map(
    ({ id, plugin, value: { title, description, view } }) => (
      <SettingsSection key={id} aria-labelledby={`plugin-settings-${id}`}>
        <SettingsTitle id={`plugin-settings-${id}`}>{title}</SettingsTitle>
        <p className='px-4 text-sm text-muted-foreground'>{description}</p>
        <PluginView
          plugin={plugin}
          view={view}
          props={{ workspaceId }}
          loading={<SectionSkeleton />}
          failed={
            <p role='alert' className='px-4 text-sm'>
              This section can’t be shown right now.
            </p>
          }
        />
      </SettingsSection>
    ),
  );
}
