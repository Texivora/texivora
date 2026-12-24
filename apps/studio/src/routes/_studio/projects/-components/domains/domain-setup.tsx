import { Button } from '@texivora/ui/components/button';
import { ExternalLink } from 'lucide-react';
import type { SiteDomain } from '../../-utils/domains';
import { CheckDomain } from './check-domain';
import { DomainProgress } from './domain-progress';
import { DomainRecords } from './domain-records';
import { RemoveDomain } from './remove-domain';

/** What to do next for a domain, in plain words. */
function nextStep(
  { bare, keptUntil, provider, status }: SiteDomain,
  published: boolean,
) {
  switch (status) {
    case 'unproven': {
      const records = bare ? 'these records' : 'this record';

      return provider
        ? `You manage this domain at ${provider.name}. Add ${records} there, and your site connects by itself.`
        : `Add ${records} where you manage this domain, and your site connects by itself.`;
    }

    case 'connecting':
      return 'This domain is yours. Your site opens here once the CNAME record works and its certificate is ready.';
    case 'failing':
      return keptUntil
        ? `Put the record back by ${keptUntil.toLocaleString()}, or your site stops opening here.`
        : 'Put the record back, or your site stops opening here.';
    case 'live':
      return published
        ? 'Keep the DNS records you added, so your site stays at this domain.'
        : 'This domain is connected. Publish your site to open it here.';
  }
}

/** The record a domain needs, how far it is, and what can be done with it. */
export function DomainSetup({
  partId,
  domain,
  published,
}: {
  partId: string;
  domain: SiteDomain;
  /** A domain shows its site only while the site is published. */
  published: boolean;
}) {
  const { checks, provider, status } = domain;
  const looking = status === 'unproven';

  return (
    <div className='space-y-2 pb-3'>
      <p className='text-xs text-muted-foreground'>
        {nextStep(domain, published)}{' '}
        {looking && provider && (
          <a
            href={provider.guide}
            target='_blank'
            rel='noreferrer'
            className='text-foreground underline underline-offset-4'
          >
            How to add it
          </a>
        )}
      </p>
      <DomainRecords domain={domain} />
      {looking && <DomainProgress domain={domain} />}
      <div className='flex gap-2'>
        {(status === 'failing' || (looking && checks !== 'often')) && (
          <CheckDomain partId={partId} domain={domain} />
        )}
        {published && ['live', 'failing'].includes(status) && (
          <Button size='sm' variant='outline' asChild>
            <a
              href={`https://${domain.domain}`}
              target='_blank'
              rel='noreferrer'
              className='cursor-pointer'
            >
              Open site <ExternalLink />
            </a>
          </Button>
        )}
        <RemoveDomain partId={partId} domain={domain} />
      </div>
    </div>
  );
}
