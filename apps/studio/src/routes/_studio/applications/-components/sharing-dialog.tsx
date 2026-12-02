import { getRouteApi } from '@tanstack/react-router';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@texivora/ui/components/dialog';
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
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          void navigate({ search: {} });
        }
      }}
    >
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Share application</DialogTitle>
        </DialogHeader>
        <SharingPanel />
      </DialogContent>
    </Dialog>
  );
}
