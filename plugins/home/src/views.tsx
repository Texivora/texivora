import { Stack } from '@texivora/base-ui-plugin';
import type { PlaceholderName } from '@texivora/plugin-sdk';
import {
  defineViews,
  PluginView,
  useContributions,
} from '@texivora/plugin-sdk-react';
import { home } from './index';

function Placeholder({ name }: { name: PlaceholderName<typeof home> }) {
  return useContributions(home, name)
    .toSorted((one, other) => one.value.label.localeCompare(other.value.label))
    .map(({ id, plugin, value }) => (
      <PluginView key={id} plugin={plugin} view={value.view} />
    ));
}

function Screen() {
  return (
    <Stack
      css={{
        root: `
          min-height: 100%;
          align-items: center;
          justify-content: center;
          padding: 1.5rem;
        `,
      }}
    >
      <Stack
        css={{
          root: 'width: 100%; max-width: 42rem; padding: 3rem 0; gap: 2rem;',
        }}
      >
        <Placeholder name='header' />
        <Stack
          css={{
            root: `
              display: grid;
              grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
              gap: 0.75rem;
            `,
          }}
        >
          <Placeholder name='cards' />
        </Stack>
        <Placeholder name='sections' />
      </Stack>
    </Stack>
  );
}

export const views = defineViews(home, { screen: Screen });
