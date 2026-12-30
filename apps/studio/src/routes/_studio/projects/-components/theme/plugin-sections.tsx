import { PluginView, useContributions } from '@texivora/plugin-sdk-react';
import { theme } from '@texivora/theme-plugin';
import { Skeleton } from '@texivora/ui/components/skeleton';
import {
  TokenList,
  TokenRow,
  TokenSection,
  TokenSectionHeader,
  TokenSectionTitle,
} from './token-section';

function SectionSkeleton({ title }: { title: string }) {
  return (
    <TokenSection>
      <TokenSectionHeader className='h-8'>
        <TokenSectionTitle>{title}</TokenSectionTitle>
      </TokenSectionHeader>
      <TokenList aria-hidden='true'>
        <TokenRow>
          <Skeleton className='h-8 w-40' />
        </TokenRow>
      </TokenList>
    </TokenSection>
  );
}

export function PluginSections({ projectId }: { projectId: string }) {
  return useContributions(theme, 'sections').map(({ id, plugin, value }) => (
    <PluginView
      key={id}
      plugin={plugin}
      view={value.view}
      props={{ projectId }}
      loading={<SectionSkeleton title={value.title} />}
      failed={
        <TokenSection>
          <TokenSectionTitle>{value.title}</TokenSectionTitle>
          <p role='alert' className='text-sm text-muted-foreground'>
            This can’t be shown right now.
          </p>
        </TokenSection>
      }
    />
  ));
}

export function PluginSectionSkeletons() {
  return useContributions(theme, 'sections').map(({ id, value }) => (
    <SectionSkeleton key={id} title={value.title} />
  ));
}
