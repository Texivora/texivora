import type { PluginSectionProps } from '@texivora/plugin-sdk-react';
import { PluginSection } from './section';

export function PluginFacts({ section }: PluginSectionProps<'facts'>) {
  return (
    <PluginSection title={section.title}>
      <dl className='grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm'>
        {section.items.map(({ label, value, url }) => (
          <div key={label} className='col-span-2 grid grid-cols-subgrid'>
            <dt className='text-muted-foreground'>{label}</dt>
            <dd>
              {url ? (
                <a
                  href={url}
                  target='_blank'
                  rel='noreferrer'
                  className='underline underline-offset-2'
                >
                  {value}
                </a>
              ) : (
                value
              )}
            </dd>
          </div>
        ))}
      </dl>
    </PluginSection>
  );
}
