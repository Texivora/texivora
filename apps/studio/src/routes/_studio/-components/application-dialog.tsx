import { useNavigate, useSearch } from '@tanstack/react-router';
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@texivora/ui/components/responsive-dialog';
import { useWorkspace } from '../-hooks/workspace';
import { ApplicationForm } from './application-form';

export function ApplicationDialog() {
  const { panel } = useSearch({ strict: false });
  const { selected, applicationId } = useWorkspace();
  const navigate = useNavigate();
  const title = 'Register application';
  const isOpen = !applicationId && panel === 'create-application';

  if (!isOpen || !selected) {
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
          <ApplicationForm key={applicationId ?? selected.id} />
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter id='dialog-form-actions' />
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
