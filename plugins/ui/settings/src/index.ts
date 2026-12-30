import { Heading, Stack, Surface, Text } from '@texivora/base-ui-plugin';
import { when } from '@texivora/plugin-sdk';
import { definePlugin } from '@texivora/plugin-sdk-react';
import { z } from 'zod';

const author = 'Texivora';

/** Draws a line above everything in a group but the first. */
const line = '&:not(:first-child) { border-top: 1px solid var(--border); }';

/**
 * Settings with a preview beside them. In a narrow pane, the preview is below
 * them, and all of it scrolls together.
 */
export const SettingsScreen = definePlugin({
  type: 'ui',
  name: 'Settings screen',
  author,
  uses: { surface: Surface },
  children: true,
  render: ({ surface, children }) =>
    surface({
      part: 'root',
      css: {
        root: 'container-type: inline-size; flex: 1; height: 100%; min-height: 0;',
      },
      children: surface({
        part: 'columns',
        css: {
          root: `
            display: grid;
            height: 100%;
            align-content: start;
            overflow: auto;

            @container (width >= 48rem) {
              grid-template-columns: minmax(0, 1fr) 21rem;
              grid-template-rows: minmax(0, 1fr);
              align-content: stretch;
              overflow: hidden;
            }
          `,
        },
        children,
      }),
    }),
});

/** The side with the settings, and the bar that saves them. */
export const SettingsMain = definePlugin({
  type: 'ui',
  name: 'Settings side',
  author,
  uses: { stack: Stack },
  children: true,
  render: ({ stack, children }) =>
    stack({
      css: {
        // In a narrow pane it is as tall as what is in it, above the preview.
        root: '@container (width >= 48rem) { min-height: 0; }',
      },
      children,
    }),
});

/** The sections, which scroll while the bar and the preview stay. */
export const SettingsSections = definePlugin({
  type: 'ui',
  name: 'Settings sections',
  author,
  uses: { stack: Stack },
  children: true,
  render: ({ stack, children }) =>
    stack({
      gap: 'large',
      css: {
        root: `
          padding: 1rem;

          @container (width >= 48rem) { flex: 1; min-height: 0; overflow: auto; }
        `,
      },
      children,
    }),
});

/** What the settings do, beside them. */
export const SettingsPreview = definePlugin({
  type: 'ui',
  name: 'Settings preview',
  author,
  props: { label: z.string() },
  children: true,
  render: ({ html, props, children }) =>
    html.aside({
      part: 'root',
      'aria-label': props.label,
      css: `
        min-width: 0;
        padding: 0 1rem 1rem;

        @container (width >= 48rem) { padding: 1rem 1rem 1rem 0; overflow: auto; }
      `,
      children,
    }),
});

export const SettingsSection = definePlugin({
  type: 'ui',
  name: 'Settings section',
  author,
  props: { title: z.string() },
  children: true,
  render: ({ html, props, children }) =>
    html.section({
      part: 'root',
      'aria-label': props.title,
      css: 'display: flex; flex-direction: column; gap: 0.5rem; min-width: 0;',
      children,
    }),
});

/** The title of a section, with room for a button beside it. */
export const SettingsHeader = definePlugin({
  type: 'ui',
  name: 'Settings header',
  author,
  uses: { heading: Heading, stack: Stack },
  props: { title: z.string() },
  children: true,
  render: ({ heading, stack, props, children }) =>
    stack({
      part: 'root',
      direction: 'across',
      gap: 'medium',
      css: { root: 'justify-content: space-between;' },
      children: [
        heading({ part: 'title', level: '2', content: props.title }),
        children,
      ],
    }),
});

/** Settings that belong together. */
export const SettingsGroup = definePlugin({
  type: 'ui',
  name: 'Settings group',
  author,
  uses: { surface: Surface },
  children: true,
  render: ({ surface, children }) =>
    surface({
      look: 'outlined',
      css: { root: 'container-type: inline-size;' },
      children,
    }),
});

const labelCss =
  'font-size: 0.875rem; line-height: 1.25rem; font-weight: 500; width: fit-content;';

/** One setting: what it is called and for, beside what changes it. */
export const SettingsField = definePlugin({
  type: 'ui',
  name: 'Settings field',
  author,
  uses: { stack: Stack, surface: Surface, text: Text },
  props: {
    label: z.string(),
    hint: z.string().optional(),
    /** The ID of the control, for one that the label belongs to. */
    controlId: z.string().optional(),
    problem: z.string().optional(),
  },
  children: true,
  render: ({ html, stack, surface, text, props, children }) =>
    surface({
      part: 'root',
      css: {
        root: `
          display: grid;
          gap: 0.5rem 1.5rem;
          padding: 0.75rem;
          ${line}

          @container (width >= 32rem) {
            grid-template-columns: minmax(0, 1fr) minmax(12rem, 20rem);
          }
        `,
      },
      children: [
        stack({
          gap: 'small',
          children: [
            when(
              props.controlId,
              html.label({
                part: 'label',
                htmlFor: props.controlId,
                css: labelCss,
                children: props.label,
              }),
              html.span({
                part: 'label',
                css: labelCss,
                children: props.label,
              }),
            ),
            when(props.hint, (hint) =>
              text({ size: 'small', tone: 'muted', content: hint }),
            ),
          ],
        }),
        stack({
          part: 'control',
          gap: 'small',
          children: [
            children,
            when(props.problem, (problem) =>
              html.div({
                role: 'alert',
                children: text({
                  size: 'small',
                  tone: 'problem',
                  content: problem,
                }),
              }),
            ),
          ],
        }),
      ],
    }),
});

/** A list of things that a section has, such as fonts. */
export const SettingsList = definePlugin({
  type: 'ui',
  name: 'Settings list',
  author,
  uses: { surface: Surface },
  children: true,
  render: ({ html, surface, children }) =>
    surface({ look: 'outlined', children: html.ul({ children }) }),
});

export const SettingsItem = definePlugin({
  type: 'ui',
  name: 'Settings item',
  author,
  children: true,
  render: ({ html, children }) =>
    html.li({
      part: 'root',
      css: `
        display: flex;
        align-items: center;
        gap: 0.75rem;
        min-height: 3rem;
        padding: 0.5rem 0.5rem 0.5rem 0.75rem;
        ${line}
      `,
      children,
    }),
});

/** Saves the settings, and says what came of it. It stays in view. */
export const SettingsBar = definePlugin({
  type: 'ui',
  name: 'Settings bar',
  author,
  uses: { stack: Stack, text: Text },
  props: { message: z.string().optional() },
  children: true,
  render: ({ html, stack, text, props, children }) =>
    stack({
      part: 'root',
      direction: 'across',
      gap: 'medium',
      css: {
        root: `
          position: sticky;
          bottom: 0;
          justify-content: space-between;
          min-height: 3rem;
          padding: 0.5rem 1rem;
          border-top: 1px solid var(--border);
          background: var(--background);
        `,
      },
      children: [
        // It is always there, as a change in it is what gets read out.
        html.div({
          role: 'status',
          children: when(props.message, (message) =>
            text({ size: 'small', tone: 'muted', content: message }),
          ),
        }),
        children,
      ],
    }),
});
