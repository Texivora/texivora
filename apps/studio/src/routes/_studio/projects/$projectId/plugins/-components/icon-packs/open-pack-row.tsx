import { useQuery } from '@tanstack/react-query';
import type { OpenPack } from '@texivora/icons-plugin/open-packs';
import type { ReactNode } from 'react';
import { PackIcon } from '../../../../-components/icons/drawing';
import { packSamplesQueryOptions } from '../../../../-utils/icon-packs';

/** An open icon pack: what it looks like, who made it and how it is licensed. */
export function OpenPackRow({
  pack,
  children,
}: {
  pack: OpenPack;
  /** What can be done with it. */
  children: ReactNode;
}) {
  const { name, total, author, license } = pack;
  const { data: samples = {} } = useQuery(packSamplesQueryOptions(pack));

  return (
    <div className='flex items-center gap-4 py-3 pr-2'>
      <div className='min-w-0 flex-1 space-y-1'>
        <p className='truncate text-sm font-medium'>{name}</p>
        <p className='text-xs text-muted-foreground'>
          {total.toLocaleString()} icons · {author.name} · {license.title}
          {license.spdx.includes('-NC') && ' (not for commercial use)'}
        </p>
      </div>
      <div className='hidden h-5 w-36 shrink-0 gap-2 overflow-hidden sm:flex'>
        {Object.entries(samples).map(([icon, drawing]) => (
          <PackIcon key={icon} icon={drawing} />
        ))}
      </div>
      <div className='flex w-16 shrink-0 justify-end'>{children}</div>
    </div>
  );
}
