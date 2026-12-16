import { Button } from '@texivora/ui/components/button';
import { ApplicationForm } from '../-components/projects/form';
import { ApplicationsSettingsLayout } from './layout';
import { SettingsLink } from './link';
import { useSettings } from './use-settings';

export function NewApplication() {
  const { workspaces } = useSettings();

  if (!workspaces.data?.length) {
    return (
      <ApplicationsSettingsLayout
        title='Connect existing site'
        description='Create a workspace before connecting an existing site.'
      >
        <Button asChild>
          <SettingsLink path='workspaces'>Manage workspaces</SettingsLink>
        </Button>
      </ApplicationsSettingsLayout>
    );
  }

  return (
    <ApplicationsSettingsLayout
      title='Connect existing site'
      description='Choose a workspace and connect an externally hosted site.'
    >
      <ApplicationForm />
    </ApplicationsSettingsLayout>
  );
}
