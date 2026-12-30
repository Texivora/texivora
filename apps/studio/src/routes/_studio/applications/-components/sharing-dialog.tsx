import { useNavigate, useSearch } from '@tanstack/react-router';
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@texivora/ui/components/responsive-dialog';
import { useWorkspace } from '../../-hooks/workspace';
import { SharingPanel } from './sharing';

export function SharingDialog() {
  const { panel } = useSearch({ strict: false });
  const { selected, applicationId } = useWorkspace();
  const navigate = useNavigate();

  if (panel !== 'sharing' || !selected || !applicationId) {
    return null;
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => {
        if (!open) {
          void navigate({
            to: '.',
            search: (previous) => ({ ...previous, panel: undefined }),
          });
        }
      }}
    >
      <ResponsiveDialogContent aria-describedby={undefined}>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Share project</ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody>
          <SharingPanel
            workspaceId={selected.id}
            applicationId={applicationId}
          />
        </ResponsiveDialogBody>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
