import { PluginView, useContributions } from '@texivora/plugin-sdk-react';
import { theme } from '@texivora/theme-plugin';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { useAllowedIn } from '../../-hooks/project-access';
import {
  TokenList,
  TokenRow,
  TokenSection,
  TokenSectionHeader,
  TokenSectionTitle,
} from './token-section';

/** What plugins add to the theme, where you can use it. */
export function useThemeSections(projectId: string) {
  return useAllowedIn(projectId, useContributions(theme, 'sections'));
}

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
  return useThemeSections(projectId).map(({ id, plugin, value }) => (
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

export function PluginSectionSkeletons({ projectId }: { projectId: string }) {
  return useThemeSections(projectId).map(({ id, value }) => (
    <SectionSkeleton key={id} title={value.title} />
  ));
}
