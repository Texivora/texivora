import { Stack, Text } from '@texivora/base-ui-plugin';
import { when } from '@texivora/plugin-sdk';
import { definePlugin } from '@texivora/plugin-sdk-react';
import { z } from 'zod';

const author = 'Texivora';

/** The slot of a small row. */
const inSmall = '[data-row-small=true] > &';
/** The slot of one with its action below the rest. */
const inStacked = '[data-row-stacked=true] > &';
/** The slots of a row that only says something. */
const withoutAction = ':not(:has(> [data-row-action]))';
/** A title right before the action, so without a description. */
const beforeAction = '&:has(+ [data-row-action])';

/**
 * One thing that someone can change or do: what it is called, what it is for,
 * and beside them what changes it. Only the title is needed, and one without an
 * action has the whole width, such as to say that a list is empty. Rows below
 * each other have a line between them. A small one is for a narrow panel with
 * many of them.
 */
export const ActionRow = definePlugin({
  type: 'ui',
  name: 'Action row',
  author,
  props: {
    isSmall: z.boolean().optional(),
    /** Gives the action a line of its own, such as for a longer text. */
    isStacked: z.boolean().optional(),
  },
  children: true,
  render: ({ html, props, children }) =>
    html.div({
      part: 'root',
      css: [
        'min-width: 0;',
        when(
          props.isSmall,
          undefined,
          `
            container-type: inline-size;

            &:not(:last-child) { border-bottom: 1px solid var(--border); }
          `,
        ),
      ],
      children: html.div({
        part: 'slots',
        'data-row-small': props.isSmall,
        'data-row-stacked': props.isStacked,
        css: [
          // What is left of the height goes below the description.
          'display: grid; grid-template-rows: auto 1fr;',
          when(
            props.isSmall,
            `
              grid-template-columns: minmax(6rem, auto) minmax(0, 1fr);
              gap: 0 0.75rem;
              font-size: 0.75rem;
              line-height: 1rem;
            `,
            `
              gap: 0 1.5rem;
              padding: 0.75rem 1rem;

              @container (width >= 32rem) {
                grid-template-columns: minmax(0, 1fr) minmax(12rem, 20rem);
              }
            `,
          ),
          `&${withoutAction} { grid-template-columns: minmax(0, 1fr); }`,
        ],
        children,
      }),
    }),
});

const titleCss = `
  grid-column: 1;
  align-self: start;
  min-width: 0;
  max-width: 100%;
  width: fit-content;
  overflow-wrap: anywhere;
  font-size: 0.875rem;
  line-height: 1.25rem;
  font-weight: 500;

  @container (width >= 32rem) {
    ${beforeAction} { grid-row: 1 / span 2; align-self: center; }
  }

  ${inSmall} {
    align-self: center;
    max-width: 8rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: inherit;
    line-height: inherit;
    font-weight: 400;
    color: var(--muted-foreground);
  }

  [data-row-small=true]${withoutAction} > & {
    max-width: 100%;
    white-space: normal;
  }
`;

const mutedCss = 'color: var(--muted-foreground); font-weight: 400;';

/** What it is called. */
export const ActionRowTitle = definePlugin({
  type: 'ui',
  name: 'Action row title',
  author,
  props: {
    /** The ID of what changes it, for one that the title belongs to. */
    controlId: z.string().optional(),
    /** For one that only says that there is nothing. */
    isMuted: z.boolean().optional(),
  },
  children: true,
  render: ({ html, props, children }) =>
    when(
      props.controlId,
      (controlId) =>
        html.label({
          part: 'root',
          htmlFor: controlId,
          css: [titleCss, when(props.isMuted, mutedCss)],
          children,
        }),
      html.div({
        part: 'root',
        css: [titleCss, when(props.isMuted, mutedCss)],
        children,
      }),
    ),
});

/** What it is for, in a sentence or so. */
export const ActionRowDescription = definePlugin({
  type: 'ui',
  name: 'Action row description',
  author,
  children: true,
  render: ({ html, children }) =>
    html.div({
      part: 'root',
      css: `
        grid-column: 1;
        min-width: 0;
        overflow-wrap: anywhere;
        font-size: 0.75rem;
        line-height: 1rem;
        color: var(--muted-foreground);

        &:not(:first-child) { margin-top: 0.125rem; }
        ${inSmall} { grid-column: 1 / -1; }
      `,
      children,
    }),
});

/**
 * What changes it. All of them end at the same edge, and a field is as wide as
 * there is room for.
 */
export const ActionRowAction = definePlugin({
  type: 'ui',
  name: 'Action row action',
  author,
  uses: { stack: Stack, text: Text },
  props: {
    /** Why it did not work, below it. */
    problem: z.string().optional(),
  },
  children: true,
  render: ({ html, stack, text, props, children }) =>
    html.div({
      part: 'root',
      'data-row-action': true,
      css: `
        min-width: 0;

        &:not(:first-child) { margin-top: 0.5rem; }

        @container (width >= 32rem) {
          grid-column: 2;
          grid-row: 1 / span 2;
          align-self: center;

          &:not(:first-child) { margin-top: 0; }
        }

        ${inSmall} { grid-column: 2; grid-row: 1; margin-top: 0; }
        ${inStacked} { grid-column: 1 / -1; grid-row: auto; margin-top: 0.25rem; }
      `,
      children: [
        stack({
          part: 'controls',
          direction: 'across',
          gap: 'medium',
          css: {
            root: `
              flex-wrap: wrap;

              @container (width >= 32rem) { justify-content: flex-end; }

              [data-row-small=true] > * > & {
                flex-wrap: nowrap;
                justify-content: flex-end;
                gap: 0.25rem;
                min-height: 2rem;
              }
            `,
          },
          children,
        }),
        when(props.problem, (problem) =>
          html.div({
            part: 'problem',
            role: 'alert',
            css: 'margin-top: 0.25rem;',
            children: text({
              size: 'small',
              tone: 'problem',
              content: problem,
            }),
          }),
        ),
      ],
    }),
});
