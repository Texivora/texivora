import { createFileRoute, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { ApplicationForm } from '../../-components/application-form';
import { ApplicationsSettingsLayout } from '../../-settings/layout';
import { useSettings } from '../../-settings/use-settings';

export const Route = createFileRoute('/_studio/settings/applications/new')({
  component: NewApplication,
});

function NewApplication() {
  const { workspaces } = useSettings();

  if (!workspaces.data?.length) {
    return (
      <ApplicationsSettingsLayout
        title='Connect existing site'
        description='Create a workspace before connecting an existing site.'
      >
        <Button asChild>
          <Link to='/settings/workspaces'>Manage workspaces</Link>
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
