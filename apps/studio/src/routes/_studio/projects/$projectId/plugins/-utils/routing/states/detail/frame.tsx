import { reactNode } from '@jfdevelops/react-layout-adapter-zod';
import { z } from 'zod';
import { createRenderState } from '../../../../../../-components/pane-layout';
import { PluginCloseButton } from '../../../../-components/close-button';
import {
  PluginDetail,
  PluginDetailDescription,
  PluginDetailHeader,
  PluginDetailHeading,
  PluginDetailTitle,
} from '../../../../-components/detail';

/** One plugin's header and content; each state fills only the content. */
export const detailFrame = createRenderState({
  state: 'DetailFrame',
  composables: (create) => ({
    Detail: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Detail`,
      wrapWith: PluginDetail,
    }),
    DetailHeader: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}DetailHeader`,
      wrapWith: PluginDetailHeader,
    }),
    DetailHeading: create({
      name: ({ capitalize, resource }) =>
        `${capitalize(resource)}DetailHeading`,
      wrapWith: PluginDetailHeading,
    }),
    DetailTitle: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}DetailTitle`,
      wrapWith: PluginDetailTitle,
    }),
    DetailDescription: create({
      name: ({ capitalize, resource }) =>
        `${capitalize(resource)}DetailDescription`,
      wrapWith: PluginDetailDescription,
    }),
  }),
  props: {
    custom: {
      icon: reactNode().optional(),
      heading: z.string().optional(),
      badges: reactNode().optional(),
      description: reactNode().optional(),
      version: z.string().optional(),
      authors: reactNode().optional(),
      sources: reactNode().optional(),
      buttons: reactNode().optional(),
    },
  },
  render: function DetailFrameRender(
    {
      children,
      icon,
      heading,
      badges,
      description,
      version,
      authors,
      sources,
      buttons,
    },
    { composables },
  ) {
    return (
      <composables.Detail aria-label={heading ?? 'Plugin'}>
        <composables.DetailHeader>
          {icon}
          <composables.DetailHeading>
            <composables.DetailTitle renderIf={Boolean(heading)}>
              {heading}
              {badges}
            </composables.DetailTitle>
            <composables.DetailDescription renderIf={Boolean(description)}>
              {description}
            </composables.DetailDescription>
            <composables.DetailDescription
              renderIf={Boolean(version)}
              className='text-xs'
            >
              Version {version}
            </composables.DetailDescription>
            <composables.DetailDescription
              renderIf={Boolean(authors)}
              className='flex flex-wrap gap-x-4 gap-y-1 text-xs'
            >
              {authors}
            </composables.DetailDescription>
            <composables.DetailDescription
              renderIf={Boolean(sources)}
              className='flex flex-wrap gap-x-4 gap-y-1 text-xs'
            >
              {sources}
            </composables.DetailDescription>
          </composables.DetailHeading>
          {buttons}
          <PluginCloseButton />
        </composables.DetailHeader>
        {children}
      </composables.Detail>
    );
  },
});
