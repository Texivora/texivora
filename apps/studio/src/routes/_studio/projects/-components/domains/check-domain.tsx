import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { checkDomain } from '../../../../../server/functions';
import { notify } from '../../../-utils/notify';
import { useSiteApp } from '../../-hooks/site-app';
import { domainsKey, type SiteDomain } from '../../-utils/domains';

/** Looks for a domain's record now, for when that is not about to happen. */
export function CheckDomain({ domain }: { domain: SiteDomain }) {
  const { projectId, partId } = useSiteApp();
  const queryClient = useQueryClient();
  const check = useMutation({
    mutationFn: () => checkDomain({ data: { projectId, domainId: domain.id } }),
    onSuccess: async ({ status }) => {
      if (status === 'failing') {
        notify.success('Checking the domain', 'This takes a minute or two.');
      }

      await queryClient.invalidateQueries({
        queryKey: domainsKey(projectId, partId),
      });
    },
    onError: (cause) =>
      notify.error('Domain could not be checked', cause.message),
  });

  return (
    <Button
      size='sm'
      variant='outline'
      disabled={check.isPending}
      className='cursor-pointer'
      onClick={() => check.mutate()}
    >
      {check.isPending && <Spinner />}
      Check now
    </Button>
  );
}
