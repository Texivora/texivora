import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import type { SiteRedirect } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { ArrowRight, X } from 'lucide-react';
import { removeRedirect } from '../../../../../server/functions';
import { notify } from '../../../-utils/notify';
import { redirectsKey } from '../../-utils/redirects';

const redirectsRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/redirects',
);

/** One redirect. A page at its old address comes before it. */
export function RedirectRow({
  redirect: { source, target },
  page,
}: {
  redirect: SiteRedirect;
  /** The page at the old address, if there is one. */
  page: string | undefined;
}) {
  const { projectId, partId } = redirectsRoute.useParams();
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () => removeRedirect({ data: { projectId, partId, source } }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: redirectsKey(projectId, partId),
      }),
    onError: (cause) =>
      notify.error('Redirect could not be removed', cause.message),
  });

  return (
    <div className='flex items-center gap-2 py-2'>
      <div className='min-w-0 flex-1'>
        <p className='flex min-w-0 flex-wrap items-center gap-x-2'>
          <span className='break-all font-medium'>{source}</span>
          <ArrowRight
            aria-label='to'
            className='size-3.5 shrink-0 text-muted-foreground'
          />
          <span className='break-all'>{target}</span>
        </p>
        {page !== undefined && (
          <p className='text-xs text-muted-foreground'>
            Not used while the page {page} has this address
          </p>
        )}
      </div>
      <Button
        type='button'
        size='icon-sm'
        variant='ghost'
        aria-label={`Remove the redirect from ${source}`}
        disabled={remove.isPending}
        className='cursor-pointer'
        onClick={() => remove.mutate()}
      >
        <X />
      </Button>
    </div>
  );
}
