import { reactNode } from '@jfdevelops/react-layout-adapter-zod';
import { z } from 'zod';
import { defineResourceSurface } from '../../-components/pages/layout';
import {
  ProjectPane,
  ProjectPaneActions,
  ProjectPaneContent,
  ProjectPaneTitle,
  ProjectPaneToolbar,
} from './pane';

export const {
  defineResourceLayout,
  createRenderState,
  createReusable,
  defineLazyDefaults,
} = defineResourceSurface({
  resources: [
    'screens',
    'collections',
    'plugins',
    'releases',
    'domains',
    'redirects',
    'siteScreens',
    'drafts',
  ],
  host: { resources: ['projects'] },
  options: {
    title: reactNode(),
    /** What the screen shows, for its loading and error messages. */
    subject: z.string(),
    actions: reactNode().optional(),
    toolbar: z.boolean().default(true),
  },
  composables: (create) => ({
    Pane: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Pane`,
      wrapWith: ProjectPane,
    }),
    Toolbar: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Toolbar`,
      wrapWith: ProjectPaneToolbar,
    }),
    Title: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Title`,
      wrapWith: ProjectPaneTitle,
    }),
    Actions: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Actions`,
      wrapWith: ProjectPaneActions,
    }),
    Content: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Content`,
      wrapWith: ProjectPaneContent,
    }),
  }),
});

/** A pane's title and actions, in the project bar, and the content below. */
export const paneState = createRenderState({
  state: 'Pane',
  props: {
    include: {
      title: 'optional',
      subject: 'optional',
      actions: 'optional',
      toolbar: 'optional',
    },
  },
  render: function PaneRender(
    { children, title, actions, toolbar },
    { composables },
  ) {
    return (
      <composables.Pane>
        {toolbar !== false && (
          <composables.Toolbar>
            <composables.Title>{title}</composables.Title>
            <composables.Actions renderIf={actions}>
              {actions}
            </composables.Actions>
          </composables.Toolbar>
        )}
        <composables.Content>{children}</composables.Content>
      </composables.Pane>
    );
  },
});

export const defaultState = paneState.createRenderState({
  state: 'default',
  render: function DefaultRender(props, { composables }) {
    return <composables.Ref {...props} />;
  },
});
