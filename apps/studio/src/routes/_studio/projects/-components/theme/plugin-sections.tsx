import { useParams } from '@tanstack/react-router';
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

type Section = ReturnType<typeof useSections>[number];

function useSections() {
  return useContributions(theme, 'sections');
}

function SectionSkeleton({
  projectId,
  section: { plugin, value },
}: {
  projectId: string;
  section: Section;
}) {
  if (value.loading) {
    return (
      <PluginView plugin={plugin} view={value.loading} props={{ projectId }} />
    );
  }

  return (
    <TokenSection>
      <TokenSectionHeader className='h-8'>
        <TokenSectionTitle>{value.title}</TokenSectionTitle>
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
  return useSections().map((section) => (
    <PluginView
      key={section.id}
      plugin={section.plugin}
      view={section.value.view}
      props={{ projectId }}
      loading={<SectionSkeleton projectId={projectId} section={section} />}
      failed={
        <TokenSection>
          <TokenSectionTitle>{section.value.title}</TokenSectionTitle>
          <p role='alert' className='text-sm text-muted-foreground'>
            This can’t be shown right now.
          </p>
        </TokenSection>
      }
    />
  ));
}

export function PluginSectionSkeletons() {
  const { projectId = '' } = useParams({ strict: false });

  return useSections().map((section) => (
    <SectionSkeleton key={section.id} projectId={projectId} section={section} />
  ));
}
