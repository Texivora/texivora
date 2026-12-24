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
      <dt className='w-10 shrink-0 text-muted-foreground'>{label}</dt>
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

/** A record to add at a domain's DNS provider. Children say how it stands. */
export function DnsRecord({
  type,
  name,
  value,
  children,
}: {
  type: 'TXT' | 'CNAME';
  name: string;
  value: string;
  children?: ReactNode;
}) {
  return (
    <section
      aria-label={`${type} record`}
      className='space-y-1 rounded-md bg-muted/50 px-3 py-2 text-xs'
    >
      <div className='flex items-center justify-between gap-2'>
        <h4 className='font-medium'>{type} record</h4>
        <span className='text-muted-foreground'>{children}</span>
      </div>
      <dl>
        <RecordValue label='Name' type={type}>
          {name}
        </RecordValue>
        <RecordValue label='Value' type={type}>
          {value}
        </RecordValue>
      </dl>
    </section>
  );
}
