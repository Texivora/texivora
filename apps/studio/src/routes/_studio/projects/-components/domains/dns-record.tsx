import { CopyButton } from '@texivora/ui/components/copy-button';
import type { ReactNode } from 'react';

function RecordValue({
  label,
  type,
  children,
}: {
  label: string;
  type: string;
  children: string;
}) {
  return (
    <div className='flex min-w-0 items-center gap-2'>
      <dt className='w-16 shrink-0 text-muted-foreground'>{label}</dt>
      <dd className='flex min-w-0 flex-1 items-center gap-1'>
        <code className='min-w-0 flex-1 font-mono break-all'>{children}</code>
        <CopyButton
          value={children}
          aria-label={`Copy ${type} ${label.toLowerCase()}`}
          className='cursor-pointer'
        />
      </dd>
    </div>
  );
}

/** A record to add at a domain's DNS provider. Children go under it. */
export function DnsRecord({
  type,
  host,
  value,
  fields = { name: 'Name', value: 'Value' },
  children,
}: {
  type: 'TXT' | 'CNAME';
  /** Its name without the registered domain, as providers ask for it. */
  host: string;
  value: string;
  /** What the provider's own form calls the two. */
  fields?: { name: string; value: string } | undefined;
  children?: ReactNode;
}) {
  return (
    <section
      aria-label={`${type} record`}
      className='space-y-1 rounded-md bg-muted/50 px-3 py-2 text-xs'
    >
      <h4 className='font-medium'>{type} record</h4>
      <dl>
        <RecordValue label={fields.name} type={type}>
          {host}
        </RecordValue>
        <RecordValue label={fields.value} type={type}>
          {value}
        </RecordValue>
      </dl>
      {children && <p className='text-muted-foreground'>{children}</p>}
    </section>
  );
}
