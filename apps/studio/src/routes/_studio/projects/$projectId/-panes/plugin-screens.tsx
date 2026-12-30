import {
  PluginScreenPage,
  PluginScreenSkeleton,
} from '../../-components/plugin-screen';
import {
  createRenderState,
  defineResourceLayout,
  errorState,
  loadingStateOf,
} from '../-layout';

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...createRenderState({
      state: 'default',
      render: function PluginScreenRender() {
        return <PluginScreenPage />;
      },
    }),
    ...loadingStateOf(PluginScreenSkeleton),
    ...errorState,
  },
});

export const PluginScreensPane = createResourceLayout({
  hostedBy: 'projects',
  resource: 'screens',
  name: 'PluginScreensPane',
  title: 'Screen',
  subject: 'this screen',
});
