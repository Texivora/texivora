import { defineResourceLayout } from '@jfdevelops/react-layout';

import { StudioFrame } from './-components/frame';

export const { Shell: StudioShell } = defineResourceLayout.withLayout({
  resources: ['workspaces', 'applications'],
  shell: {
    render: function ShellRender(_props, { children }) {
      return <StudioFrame>{children}</StudioFrame>;
    },
  },
  layout: {
    render: function ResourcePage({ children }) {
      return <>{children}</>;
    },
  },
});
