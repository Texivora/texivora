import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Spinner } from '@texivora/ui/components/spinner';
import { ExternalLink } from 'lucide-react';
import { checkDomain } from '../../../../../server/functions';
import { notify } from '../../../-utils/notify';
import { domainsKey, type SiteDomain } from '../../-utils/domains';
import { DnsRecord } from './dns-record';
import { RemoveDomain } from './remove-domain';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

type Proof = Awaited<ReturnType<typeof checkDomain>>['proof'];

/** What to do next for a domain, in plain words. */
function nextStep({ status, keptUntil }: SiteDomain, published: boolean) {
  switch (status) {
    case 'unproven':
      return 'Add both records where you manage this domain, then check it.';
    case 'connecting':
      return 'This domain is yours. Your site opens here once the CNAME record is found and its certificate is ready.';
    case 'failing':
      return keptUntil
        ? `Put the TXT record back by ${keptUntil.toLocaleString()}, or your site stops opening here.`
        : 'Put the TXT record back, or your site stops opening here.';
    case 'live':
      return published
        ? 'Keep both records, so your site stays at this domain.'
        : 'This domain is connected. Publish your site to open it here.';
  }
}

/** What a check found, when the domain's status does not already say it. */
function checkResult(proof: Proof, status: SiteDomain['status']) {
  switch (proof) {
    case 'held':
      return 'Another site still uses this domain. Remove its TXT record first, then check again.';
    case 'missing':
      return 'The TXT record was not found. A new record can take a while to show up.';
    case 'unknown':
      return 'The TXT record could not be confirmed yet. Try again in a few minutes.';
    case 'found':
      return status === 'failing'
        ? 'The TXT record is back. This updates within a few minutes.'
        : undefined;
  }
}

/** Whether the record that points the domain at us does its job. */
function pointing(status: SiteDomain['status']) {
  switch (status) {
    case 'live':
    case 'failing':
      return 'Found';
    case 'connecting':
      return 'Waiting';
    case 'unproven':
      return undefined;
  }
}

/** How the TXT record stands: as last checked here, or as its status says. */
function proving({ status, checkedAt }: SiteDomain, proof?: Proof) {
  switch (proof) {
    case 'found':
    case 'held':
      return 'Found';
    case 'missing':
      return 'Not found';
    case 'unknown':
      return 'Not confirmed';
    case undefined:
      break;
  }

  switch (status) {
    case 'live':
    case 'connecting':
      return 'Found';
    case 'failing':
      return 'Not found';
    case 'unproven':
      return checkedAt ? 'Not confirmed' : 'Not checked yet';
  }
}

/** The records a domain needs, how far it is, and what can be done with it. */
export function DomainSetup({
  partId,
  domain,
  pointsTo,
  published,
}: {
  partId: string;
  domain: SiteDomain;
  pointsTo: string;
  /** A domain shows its site only while the site is published. */
  published: boolean;
}) {
  const { projectId } = projectRoute.useParams();
  const queryClient = useQueryClient();
  const check = useMutation({
    mutationFn: () => checkDomain({ data: { projectId, domainId: domain.id } }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: domainsKey(projectId, partId),
      }),
    onError: (cause) =>
      notify.error('Domain could not be checked', cause.message),
  });
  // Once the domain's status changes, the check before it says nothing more.
  const proof =
    check.data?.status === domain.status ? check.data.proof : undefined;
  const result = proof && checkResult(proof, domain.status);

  return (
    <div className='space-y-2 pb-3'>
      <p className='text-xs text-muted-foreground'>
        {nextStep(domain, published)}
      </p>
      <DnsRecord
        type='TXT'
        name={domain.record.name}
        value={domain.record.value}
      >
        {proving(domain, proof)}
      </DnsRecord>
      <DnsRecord type='CNAME' name={domain.domain} value={pointsTo}>
        {pointing(domain.status)}
      </DnsRecord>
      {domain.bare && domain.status !== 'live' && (
        <p className='text-xs text-muted-foreground'>
          Not every DNS provider allows a CNAME record on a domain without{' '}
          <code>www</code>. If yours refuses it, add{' '}
          <code>www.{domain.domain}</code> instead.
        </p>
      )}
      {result && (
        <p role='status' className='text-xs'>
          {result}
        </p>
      )}
      <div className='flex gap-2'>
        {domain.status !== 'live' && (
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
        )}
        {published && ['live', 'failing'].includes(domain.status) && (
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
