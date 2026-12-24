import type { PluginSectionProps } from '@texivora/plugin-sdk-react';
import { PluginSection } from './section';

export function PluginText({ section }: PluginSectionProps<'text'>) {
  return (
    <PluginSection title={section.title}>
      <p className='text-sm whitespace-pre-line text-muted-foreground'>
        {section.text}
      </p>
    </PluginSection>
  );
}
