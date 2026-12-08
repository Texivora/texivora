import { createFileRoute } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { ApplicationForm } from '../../-components/projects/form';
import { ApplicationsSettingsLayout } from '../../-settings/layout';
import { SettingsLink } from '../../-settings/link';
import { useSettings } from '../../-settings/use-settings';

export const Route = createFileRoute('/_studio/settings/applications/new')({
  component: NewApplication,
});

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
