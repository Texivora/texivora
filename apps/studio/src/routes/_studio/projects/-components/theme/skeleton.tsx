import { getRouteApi } from '@tanstack/react-router';
import { starterTheme } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { cn } from '@texivora/ui/lib/utils';
import { GripVertical, Plus, Trash2 } from 'lucide-react';
import { ProjectPaneSkeleton } from '../pane-skeleton';
import { ThemeLayout, ThemePreviews, ThemeTokens } from './layout';
import { PluginSectionSkeletons } from './plugin-sections';
import { ThemePreview } from './preview';
import {
  TokenAction,
  TokenActions,
  TokenList,
  TokenRow,
  TokenSection,
  TokenSectionHeader,
  TokenSectionTitle,
} from './token-section';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

// Most themes have about as much as the one that projects start with.
const theme = starterTheme();

const sections = [
  {
    title: 'Colors',
    add: 'Add color',
    tokens: theme.colors,
    fields: ['w-40', 'w-33', 'w-33'],
  },
  {
    title: 'Spacing',
    add: 'Add space',
    tokens: theme.spacing,
    fields: ['w-40', 'w-24'],
  },
  {
    title: 'Radii',
    add: 'Add radius',
    tokens: theme.radii,
    fields: ['w-40', 'w-24'],
  },
  {
    title: 'Text styles',
    add: 'Add text style',
    tokens: theme.textStyles,
    fields: ['w-40', 'w-36', 'w-20', 'w-20', 'w-20', 'w-24'],
  },
];

/** A project's theme while it loads. */
export function ThemeSkeleton() {
  const { projectId } = projectRoute.useParams();

  return (
    <ProjectPaneSkeleton label='the theme'>
      <ThemeLayout>
        <ThemeTokens disabled>
          <TokenSection>
            <TokenSectionTitle>Published colors</TokenSectionTitle>
            <Skeleton className='h-9 w-full max-w-xs' />
          </TokenSection>
          {sections.map(({ title, add, tokens, fields }) => (
            <TokenSection key={title}>
              <TokenSectionHeader>
                <TokenSectionTitle>{title}</TokenSectionTitle>
                <Button type='button' variant='ghost' size='sm'>
                  <Plus />
                  {add}
                </Button>
              </TokenSectionHeader>
              <TokenList aria-hidden='true'>
                {tokens.map(({ id }) => (
                  <TokenRow key={id}>
                    <span className='flex h-8 w-5 shrink-0 items-center justify-center text-muted-foreground opacity-50'>
                      <GripVertical className='size-4' />
                    </span>
                    {fields.map((width, field) => (
                      <Skeleton
                        // biome-ignore lint/suspicious/noArrayIndexKey: the fields never change.
                        key={field}
                        className={cn('h-8', width)}
                      />
                    ))}
                    <TokenActions>
                      <TokenAction>
                        <Trash2 />
                      </TokenAction>
                    </TokenActions>
                  </TokenRow>
                ))}
              </TokenList>
            </TokenSection>
          ))}
          <PluginSectionSkeletons projectId={projectId} />
        </ThemeTokens>
        <ThemePreviews aria-hidden='true'>
          {(['light', 'dark'] as const).map((scheme) => (
            <Skeleton key={scheme} className='rounded-lg'>
              {/* Only for its size. */}
              <ThemePreview
                theme={theme}
                scheme={scheme}
                className='invisible'
              />
            </Skeleton>
          ))}
        </ThemePreviews>
      </ThemeLayout>
    </ProjectPaneSkeleton>
  );
}
