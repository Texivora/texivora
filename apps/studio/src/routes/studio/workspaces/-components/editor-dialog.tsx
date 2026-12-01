import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@texivora/ui/components/dialog';
import { Button } from '@texivora/ui/components/button';
import { useWorkspace } from '../../-hooks/workspace';
import { WorkspaceForm } from './form';
import { WorkspaceImageEditor } from './image-editor';

export function WorkspaceEditorDialog() {
  const { panel, editor } = useSearch({ strict: false });
  const { selected: workspace } = useWorkspace();
  const navigate = useNavigate();
  const isNew = editor === 'new';
  const title = isNew ? 'New workspace' : 'Edit workspace';

  if (!isNew && (panel !== 'edit' || !workspace)) {
    return null;
  }

  let settings = null;

  if (workspace) {
    settings = (
      <>
        <WorkspaceImageEditor />
        <Button variant="destructive" asChild>
          <Link to="/studio/workspaces/$workspaceId" params={{ workspaceId: workspace.id }} search={{ panel: 'delete' }}>
            Delete workspace
          </Link>
        </Button>
      </>
    );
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
        {settings}
      </DialogContent>
    </Dialog>
  );
}
