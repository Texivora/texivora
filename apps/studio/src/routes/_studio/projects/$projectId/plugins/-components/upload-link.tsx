import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Upload } from 'lucide-react';
import { useProjectPermission } from '../../../-hooks/project-access';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Opens where the workspace's owner adds icons of their own. */
export function UploadIconsLink() {
  const { projectId } = projectRoute.useParams();
  const canManage = useProjectPermission('workspace.manageProject');

  if (!canManage) {
    return null;
  }

  return (
    <Button asChild size='sm' variant='outline'>
      <Link
        from='/projects/$projectId/plugins'
        to='/projects/$projectId/plugins/upload'
        params={{ projectId }}
        search={(previous) => previous}
      >
        <Upload />
        Upload icons
      </Link>
    </Button>
  );
}
