import { PluginView } from '@texivora/plugin-sdk-react';
import { useIsMobile } from '@texivora/ui/hooks/use-mobile';
import { SettingsPageLayout } from './layout';
import { SettingsHub } from './navigation';
import { useSettingsPage } from './pages';
import { useLoadedSettings } from './use-settings';

/** The open page of the settings, as the studio route loaded it. */
export function SettingsScreen() {
  const settings = useLoadedSettings();
  const page = useSettingsPage();
  const isMobile = useIsMobile();

  if (settings?.scope?.isHub && isMobile) {
    return <SettingsHub />;
  }

  if (!settings?.scope || !page) {
    return <div className='p-6'>Settings unavailable.</div>;
  }

  const {
    id,
    plugin,
    value: { label, description, view },
  } = page;

  return (
    <SettingsPageLayout title={label} description={description}>
      <PluginView
        key={id}
        plugin={plugin}
        view={view}
        failed={
          <p role='alert' className='text-sm'>
            These settings can’t be shown right now.
          </p>
        }
      />
    </SettingsPageLayout>
  );
}
