import { useMutation, useQueryClient } from '@tanstack/react-query';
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
import { removeDomain } from '../../../../../server/functions';
import { notify } from '../../../-utils/notify';
import { domainsKey, type SiteDomain } from '../../-utils/domains';

const domainsRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/domains',
);

/** Takes a domain off its site, after asking. */
export function RemoveDomain({
  domain,
}: {
  domain: Pick<SiteDomain, 'id' | 'domain'>;
}) {
  const { projectId, partId } = domainsRoute.useParams();
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () =>
      removeDomain({ data: { projectId, domainId: domain.id } }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: domainsKey(projectId, partId),
      }),
    onError: (cause) =>
      notify.error('Domain could not be removed', cause.message),
  });

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          size='sm'
          variant='ghost'
          disabled={remove.isPending}
          className='cursor-pointer'
        >
          Remove
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {domain.domain}?</AlertDialogTitle>
          <AlertDialogDescription>
            Your site stops opening at this domain. To use it again, you add it
            as a new domain with a new record.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className='cursor-pointer'>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            className='cursor-pointer'
            onClick={() => remove.mutate()}
          >
            Remove domain
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
