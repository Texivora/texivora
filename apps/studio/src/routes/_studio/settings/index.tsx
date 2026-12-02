import { createFileRoute } from '@tanstack/react-router';
import { useIsMobile } from '@texivora/ui/hooks/use-mobile';
import { SettingsHub } from '../-settings/navigation';
import { WorkspaceSettings } from '../-settings/workspaces';

export const Route = createFileRoute('/_studio/settings/')({
  component: SettingsIndex,
});

function SettingsIndex() {
  const isMobile = useIsMobile();

  return isMobile ? <SettingsHub /> : <WorkspaceSettings />;
}
