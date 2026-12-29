import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@texivora/ui/components/alert-dialog';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { unpublishSite } from '../../../../../server/functions';
import { notify } from '../../../-utils/notify';
import { useProjectPermission } from '../../-hooks/project-access';
import { refreshSites } from '../../-utils/domains';
import { allReleases, releasesQueryOptions } from '../../-utils/releases';

const releasesRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/releases',
);

/** Takes a live site offline, after asking. */
export function UnpublishSite() {
  const { projectId, partId } = releasesRoute.useParams();
  const queryClient = useQueryClient();
  const canPublish = useProjectPermission('workspace.publishSite');
  const releases = useQuery(
    releasesQueryOptions(projectId, partId, allReleases),
  );
  const unpublish = useMutation({
    mutationFn: () => unpublishSite({ data: { projectId, partId } }),
    onSuccess: async () => {
      notify.success('Site unpublished');
      await refreshSites(queryClient, projectId);
    },
    onError: (cause) => notify.error('Unpublish failed', cause.message),
  });

  if (!canPublish || !releases.data?.liveReleaseId) {
    return null;
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          size='sm'
          variant='outline'
          disabled={unpublish.isPending}
          className='cursor-pointer'
        >
          {unpublish.isPending && <Spinner />}
          Unpublish
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Unpublish this site?</AlertDialogTitle>
          <AlertDialogDescription>
            Nobody can open it until you publish it again. Its releases, address
            and domains are kept.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className='cursor-pointer'>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            className='cursor-pointer'
            onClick={() => unpublish.mutate()}
          >
            Unpublish site
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
