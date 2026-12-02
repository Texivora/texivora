import { useNavigate, useSearch } from '@tanstack/react-router';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@texivora/ui/components/dialog';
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
        <WorkspaceForm key={workspace?.id ?? 'new'} />
      </DialogContent>
    </Dialog>
  );
}
