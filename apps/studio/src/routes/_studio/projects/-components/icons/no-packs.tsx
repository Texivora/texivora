import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { useProjectPermission } from '../../-hooks/project-access';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Says where icons come from, in a project without a pack. */
export function NoPacks() {
  const { projectId } = projectRoute.useParams();
  const canInstall = useProjectPermission('workspace.installPlugins');

  return (
    <div className='flex flex-col items-center gap-3 py-4 text-center text-sm text-balance text-muted-foreground'>
      <p>Icons come from packs, and this project has none yet.</p>
      {canInstall && (
        <Button asChild size='sm' variant='outline'>
          <Link to='/projects/$projectId/plugins' params={{ projectId }}>
            Install a pack
          </Link>
        </Button>
      )}
    </div>
  );
}
