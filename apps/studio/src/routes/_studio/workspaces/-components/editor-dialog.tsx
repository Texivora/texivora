import { useNavigate, useSearch } from '@tanstack/react-router';
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@texivora/ui/components/responsive-dialog';
import { useWorkspace } from '../../-hooks/workspace';
import { WorkspaceForm } from './form';

export function WorkspaceEditorDialog() {
  const { editor } = useSearch({ strict: false });
  const { selected: workspace } = useWorkspace();
  const navigate = useNavigate();
  const isNew = editor === 'new';
  const title = 'New workspace';

  if (!isNew) {
    return null;
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(open) => {
        if (!open) {
          void navigate({ to: '.', search: {} });
        }
      }}
    >
      <ResponsiveDialogContent aria-describedby={undefined}>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>{title}</ResponsiveDialogTitle>
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody>
          <WorkspaceForm key={workspace?.id ?? 'new'} />
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter id='dialog-form-actions' />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
