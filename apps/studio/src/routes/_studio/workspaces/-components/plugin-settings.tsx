import { PluginView, useContributions } from '@texivora/plugin-sdk-react';
import {
  SettingsGroup,
  SettingsRow,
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
        <SettingsRow key={width}>
          <div>
            <div className='flex h-5 items-center'>
              <Skeleton className={`h-3.5 ${width}`} />
            </div>
            <div className='flex h-4 items-center'>
              <Skeleton className='h-3 w-56 max-w-full' />
            </div>
          </div>
        </SettingsRow>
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
