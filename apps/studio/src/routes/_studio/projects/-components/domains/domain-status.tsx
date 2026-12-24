import { Badge } from '@texivora/ui/components/badge';
import type { SiteDomain } from '../../-utils/domains';

export function DomainStatus({ status }: Pick<SiteDomain, 'status'>) {
  switch (status) {
    case 'live':
      return <Badge>Live</Badge>;
    case 'connecting':
      return <Badge variant='secondary'>Connecting</Badge>;
    case 'failing':
      return <Badge variant='destructive'>Record missing</Badge>;
    case 'unproven':
      return <Badge variant='outline'>Not connected</Badge>;
  }
}
