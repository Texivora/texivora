import { Button } from '@texivora/ui/components/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@texivora/ui/components/collapsible';
import type { SiteDomain } from '../../-utils/domains';
import { DnsRecord } from './dns-record';

/** The one record a domain needs, and the second one for when it can't do. */
export function DomainRecords({ domain }: { domain: SiteDomain }) {
  const { pointer, provider, record, status } = domain;

  if (domain.bare) {
    return (
      <>
        <DnsRecord type='CNAME' {...pointer} fields={provider?.fields} />
        <DnsRecord type='TXT' {...record} />
        <p className='text-xs text-muted-foreground'>
          A domain without <code>www</code> needs both records, and not every
          provider allows the first one. If yours refuses it, add{' '}
          <code>www.{domain.domain}</code> instead, which needs only one.
        </p>
      </>
    );
  }

  return (
    <>
      <DnsRecord type='CNAME' {...pointer} fields={provider?.fields}>
        {provider?.note}
      </DnsRecord>
      {(status === 'unproven' || status === 'failing') && (
        <Collapsible className='space-y-2'>
          <CollapsibleTrigger asChild>
            <Button
              size='sm'
              variant='link'
              className='h-auto cursor-pointer p-0 text-xs text-muted-foreground'
            >
              Added it, but it isn’t found?
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className='space-y-2'>
            <p className='text-xs text-muted-foreground'>
              Some providers hide the record above. Add this one too, and keep
              both.
            </p>
            <DnsRecord type='TXT' {...record} />
          </CollapsibleContent>
        </Collapsible>
      )}
    </>
  );
}
