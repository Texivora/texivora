import { Button } from '@texivora/ui/components/button';
import { ChevronLeft, X } from 'lucide-react';
import { SettingsLink } from './link';
import { useSettings } from './use-settings';

export function SettingsMobileBar() {
  const {
    isHub,
    isDetail,
    isNew,
    section,
    selected,
    application,
    close,
    parentWorkspaceId,
  } = useSettings();
  const list = section === 'workspaces' ? 'workspaces' : 'applications';
  const resource = section === 'workspaces' ? selected : application;
  let title = section === 'workspaces' ? 'Workspaces' : 'Projects';

  if (section === 'appearance') {
    title = 'Appearance';
  }

  if (section === 'keybindings') {
    title = 'Keyboard shortcuts';
  }

  if (isHub) {
    title = 'Settings';
  } else if (isNew) {
    title = 'Connect existing site';
  } else if (isDetail) {
    title = resource?.name ?? 'Unavailable';
  }

  return (
    <div
      data-slot='settings-mobile-bar'
      className='flex h-14 shrink-0 items-center justify-between gap-2 border-b px-1'
    >
      <div className='flex w-10 justify-start'>
        {isHub ? null : (
          <Button variant='ghost' size='icon' asChild>
            <SettingsLink
              path={
                parentWorkspaceId
                  ? `workspaces/${parentWorkspaceId}`
                  : isDetail || isNew
                    ? list
                    : ''
              }
              aria-label={
                parentWorkspaceId ? 'Back to workspace settings' : 'Back'
              }
              replace
            >
              <ChevronLeft />
            </SettingsLink>
          </Button>
        )}
      </div>
      <h2 className='truncate font-semibold'>{title}</h2>
      <div className='flex w-10 justify-end'>
        <Button
          variant='ghost'
          size='icon'
          aria-label='Close settings'
          onClick={close}
        >
          <X />
        </Button>
      </div>
    </div>
  );
}
