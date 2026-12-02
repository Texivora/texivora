import { createFileRoute, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { ApplicationForm } from '../../-components/application-form';
import { ApplicationsSettingsLayout } from '../../-settings/layout';
import { useSettings } from '../../-settings/use-settings';

export const Route = createFileRoute('/studio/settings/applications/new')({
  component: NewApplication,
});

function NewApplication() {
  const { workspaces } = useSettings();

  if (!workspaces.data?.length) {
    return (
      <ApplicationsSettingsLayout
        title='New application'
        description='Create a workspace before registering an application.'
      >
        <Button asChild>
          <Link to='/studio/settings/workspaces'>Manage workspaces</Link>
        </Button>
      </ApplicationsSettingsLayout>
    );
  }

  return (
    <ApplicationsSettingsLayout
      title='New application'
      description='Choose a workspace and add the details for your application.'
    >
      <ApplicationForm />
    </ApplicationsSettingsLayout>
  );
}
