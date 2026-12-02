import { getRouteApi } from '@tanstack/react-router';
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@texivora/ui/components/responsive-dialog';
import { useWorkspace } from '../../-hooks/workspace';
import { SharingPanel } from './sharing';

const route = getRouteApi('/_studio/applications/$applicationId');

export function SharingDialog() {
  const { panel } = route.useSearch();
  const { selected } = useWorkspace();
  const navigate = route.useNavigate();

  if (panel !== 'sharing' || !selected) {
    return null;
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => {
        if (!open) {
          void navigate({ search: {} });
        }
      }}
    >
      <ResponsiveDialogContent aria-describedby={undefined}>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Share application</ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody>
          <SharingPanel />
        </ResponsiveDialogBody>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
