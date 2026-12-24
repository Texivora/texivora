import { reactNode } from '@jfdevelops/react-layout-adapter-zod';
import { SearchX } from 'lucide-react';
import { z } from 'zod';
import { defineResourceSurface } from '../../../-layout';
import { PaneEmpty, PaneError } from '../-layout';
import { PluginCloseButton } from './-components/close-button';
import {
  PluginDetail,
  PluginDetailDescription,
  PluginDetailHeader,
  PluginDetailHeading,
  PluginDetailTitle,
} from './-components/detail';

const { defineResourceLayout, createRenderState } = defineResourceSurface({
  resources: ['plugin'],
  host: { resources: ['projects'] },
  options: {
    title: z.string().optional(),
    badges: reactNode().optional(),
    description: reactNode().optional(),
    version: z.string().optional(),
    actions: reactNode().optional(),
  },
  composables: (create) => ({
    Detail: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Detail`,
      wrapWith: PluginDetail,
    }),
    Header: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Header`,
      wrapWith: PluginDetailHeader,
    }),
    Heading: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Heading`,
      wrapWith: PluginDetailHeading,
    }),
    Title: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Title`,
      wrapWith: PluginDetailTitle,
    }),
    Description: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Description`,
      wrapWith: PluginDetailDescription,
    }),
  }),
});

/** A plugin's header and content; each state fills only the content. */
const detailState = createRenderState({
  state: 'Detail',
  props: {
    include: {
      title: 'optional',
      badges: 'optional',
      description: 'optional',
      version: 'optional',
      actions: 'optional',
    },
  },
  render: function DetailRender(
    { children, title, badges, description, version, actions },
    { composables },
  ) {
    return (
      <composables.Detail aria-label={title ?? 'Plugin'}>
        <composables.Header>
          <composables.Heading>
            <composables.Title renderIf={Boolean(title)}>
              {title}
              {badges}
            </composables.Title>
            <composables.Description renderIf={Boolean(description)}>
              {description}
            </composables.Description>
            <composables.Description
              renderIf={Boolean(version)}
              className='text-xs'
            >
              Version {version}
            </composables.Description>
          </composables.Heading>
          {actions}
          <PluginCloseButton />
        </composables.Header>
        {children}
      </composables.Detail>
    );
  },
});

const defaultState = detailState.createRenderState({
  state: 'default',
  render: function DefaultRender(props, { composables }) {
    return <composables.Ref {...props} />;
  },
});

const notFoundState = detailState.createRenderState({
  state: 'NotFound',
  render: function NotFoundRender(props, { composables }) {
    return (
      <composables.Ref {...props}>
        <PaneEmpty
          icon={<SearchX />}
          title='Plugin not found'
          description='It may have been removed, or the link is wrong.'
        />
      </composables.Ref>
    );
  },
});

const errorState = detailState.createRenderState({
  state: 'Error',
  render: function ErrorRender(props, { composables }) {
    return (
      <composables.Ref {...props}>
        <PaneError subject='this plugin' />
      </composables.Ref>
    );
  },
});

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...defaultState,
    ...notFoundState,
    ...errorState,
  },
});

/** The page of one plugin. Its data comes with the list it opens beside. */
export const PluginLayout = createResourceLayout({
  hostedBy: 'projects',
  resource: 'plugin',
  name: 'PluginLayout',
});
