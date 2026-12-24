import { Spinner } from '@texivora/ui/components/spinner';
import type { SiteDomain } from '../../-utils/domains';

/** How the search for a domain's record goes, while nobody proved it. */
export function DomainProgress({
  domain: { proof, checks },
}: {
  domain: SiteDomain;
}) {
  if (proof === 'held') {
    return (
      <p role='status' className='text-xs'>
        Another site still uses this domain. Remove its record first.
      </p>
    );
  }

  switch (checks) {
    case 'often':
      return (
        <p role='status' className='flex items-center gap-2 text-xs'>
          <Spinner className='size-3' />
          Looking for the record. You don’t have to wait here.
        </p>
      );
    case 'sometimes':
      return (
        <p role='status' className='text-xs'>
          The record was not found yet. We still look for it now and then.
        </p>
      );
    case 'stopped':
      return (
        <p role='status' className='text-xs'>
          The record was not found, so we stopped looking for it.
        </p>
      );
  }
}
