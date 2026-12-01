import { useNavigate, useSearch } from '@tanstack/react-router';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@texivora/ui/components/dialog';
import { useWorkspace } from '../-hooks/workspace';
import { ApplicationForm } from './application-form';

export function ApplicationDialog() {
  const { panel } = useSearch({ strict: false });
  const { selected, applicationId } = useWorkspace();
  const navigate = useNavigate();
  const title = applicationId ? 'Manage application' : 'Register application';
  const isOpen = applicationId ? panel === 'edit' : panel === 'create-application';

  if (!isOpen || !selected) {
    return null;
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          void navigate({ to: '.', search: {} });
        }
      }}
    >
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <ApplicationForm key={applicationId ?? selected.id} />
      </DialogContent>
    </Dialog>
  );
}
