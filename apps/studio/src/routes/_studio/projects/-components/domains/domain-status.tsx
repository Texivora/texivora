import { Badge } from '@texivora/ui/components/badge';
import type { SiteDomain } from '../../-utils/domains';

export function DomainStatus({
  status,
  published,
}: Pick<SiteDomain, 'status'> & { published: boolean }) {
  switch (status) {
    case 'live':
      return published ? (
        <Badge variant='success'>Live</Badge>
      ) : (
        <Badge variant='warning'>Site not published</Badge>
      );
    case 'connecting':
      return <Badge variant='info'>Connecting</Badge>;
    case 'failing':
      return <Badge variant='destructive'>Record missing</Badge>;
    case 'unproven':
      return <Badge variant='outline'>Not connected</Badge>;
  }
}
