import { PluginBrowser } from '../../-components/plugins/browser';
import {
  defineResourceLayout,
  errorState,
  loadingState,
  paneState,
} from '../-layout';

const pluginsState = paneState.createRenderState({
  state: 'default',
  render: function PluginsPage(props, { composables }) {
    return (
      <composables.Ref {...props}>
        <PluginBrowser />
      </composables.Ref>
    );
  },
});

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...pluginsState,
    ...loadingState,
    ...errorState,
  },
});

export const PluginsPane = createResourceLayout({
  hostedBy: 'projects',
  resource: 'plugins',
  name: 'PluginsPane',
  title: 'Plugins',
  subject: 'the plugins',
});
