import { defineUiPlugin } from '@texivora/define-plugin';
import { pageImage } from '@texivora/editor-plugin';
import { match, when } from '@texivora/plugin-sdk';
import { z } from 'zod';

/** Where the image goes: above the words, beside them or nowhere. */
const look = z.enum(['image', 'compact', 'text']);

/** A link with its title, description and image, as a card. */
export const LinkCard = defineUiPlugin({
  name: 'Link card',
  props: {
    url: z.string().max(2000).optional().meta({ title: 'Link' }),
    title: z.string().max(2000).optional().meta({ title: 'Title' }),
    description: z.string().max(2000).optional().meta({ title: 'Description' }),
    site: z.string().max(2000).optional().meta({ title: 'Site' }),
    icon: pageImage().optional().meta({ title: 'Icon' }),
    image: pageImage().optional().meta({ title: 'Image' }),
    look: look.meta({ title: 'Look' }),
  },
  render: ({ html, props }) => {
    const image = when(props.image, (src) =>
      html.img({
        part: 'image',
        src,
        alt: '',
        loading: 'lazy',
        css: [
          `
            display: block;
            width: 100%;
            min-width: 0;
            object-fit: cover;
          `,
          match(props.look, {
            image: `
              aspect-ratio: 1200 / 630;
              border-bottom: 1px solid var(--border);
            `,
            compact: `
              order: 1;
              flex: 0 0 34%;
              width: 34%;
              border-left: 1px solid var(--border);
            `,
            text: 'display: none;',
          }),
        ],
      }),
    );

    return html.a({
      part: 'root',
      href: props.url,
      css: [
        `
          display: flex;
          flex-direction: column;
          min-width: 0;
          overflow: hidden;
          border: 1px solid var(--border);
          border-radius: var(--radius);
          background: var(--background);
          color: var(--foreground);
          text-decoration: none;

          &:hover { border-color: var(--muted-foreground); }
          &:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
        `,
        match(props.look, {
          image: '',
          compact: 'flex-direction: row;',
          text: '',
        }),
      ],
      children: [
        image,
        html.div({
          part: 'details',
          css: `
            display: flex;
            flex: 1 1 auto;
            flex-direction: column;
            gap: 0.375rem;
            min-width: 0;
            padding: 1rem 1.125rem 1.125rem;
            overflow-wrap: anywhere;
          `,
          children: [
            when(props.icon, (src) =>
              html.img({
                part: 'icon',
                src,
                alt: '',
                css: `
                  width: 2rem;
                  height: 2rem;
                  border-radius: 0.375rem;
                  object-fit: contain;
                `,
              }),
            ),
            when(props.site, (site) =>
              html.span({
                part: 'site',
                css: `
                  color: var(--muted-foreground);
                  font-size: 0.75rem;
                  line-height: 1rem;
                `,
                children: site,
              }),
            ),
            html.strong({
              part: 'title',
              css: `
                font-size: 1rem;
                font-weight: 600;
                line-height: 1.375rem;
              `,
              children: when(props.title, (title) => title, props.url),
            }),
            when(props.description, (description) =>
              html.span({
                part: 'description',
                css: `
                  color: var(--muted-foreground);
                  font-size: 0.875rem;
                  line-height: 1.25rem;
                `,
                children: description,
              }),
            ),
          ],
        }),
      ],
    });
  },
});
