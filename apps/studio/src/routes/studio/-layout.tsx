import { defineResourceLayout } from '@jfdevelops/react-layout';

import { reactNode } from '@jfdevelops/react-layout-adapter-zod';

import { z } from 'zod';

import { Page } from '@management-platform/ui/components/page';

import { StudioFrame } from './-components/frame';

export const { createResourceLayout, Shell: StudioShell } = defineResourceLayout.withLayout({
  resources: ['workspaces', 'applications'],
  options: { title: z.string(), description: z.string() },
  shell: {
    render: function ShellRender(_props, { children }) {
      return <StudioFrame>{children}</StudioFrame>;
    },
  },
  layout: {
    props: {
      include: { title: true, description: true },
      custom: {
        actions: reactNode().optional(),
      },
    },
    render: function ResourcePage({ title, description, children, actions }) {
      return (
        <Page title={title} description={description} actions={actions}>
          {children}
        </Page>
      );
    },
  },
});
