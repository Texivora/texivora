import { z } from 'zod';
import { legacyPageDocument } from './legacy-pages';
import { positionedPageAppearance } from './page-appearance';

const pageLength = z
  .object({
    value: z.number().finite().min(0).max(10000),
    unit: z.enum(['px', '%', 'rem', 'em', 'vw', 'vh']),
  })
  .strict();
const nodeId = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const geometry = {
  id: nodeId,
  parentId: nodeId.nullable(),
  x: z.number().finite().min(0).max(100000),
  y: z.number().finite().min(0).max(100000),
  width: pageLength.refine(
    (length) => length.value > 0,
    'Enter a positive width.',
  ),
  height: pageLength.refine(
    (length) => length.value > 0,
    'Enter a positive height.',
  ),
};
const legacyPageNode = z.discriminatedUnion('type', [
  z
    .object({
      ...geometry,
      type: z.literal('rectangle'),
      layout: z.enum(['free', 'vertical', 'horizontal']),
      gap: pageLength,
      padding: pageLength,
      text: z.string().max(2000),
    })
    .strict(),
  z.object({ ...geometry, type: z.literal('circle') }).strict(),
  z
    .object({
      ...geometry,
      type: z.literal('text'),
      text: z.string().max(2000),
      variant: z.enum(['heading', 'paragraph']),
    })
    .strict(),
]);

const legacyPositionedPageDocument = z
  .object({
    version: z.literal(2),
    nodes: z.array(legacyPageNode).min(1).max(100),
  })
  .strict()
  .superRefine(validatePageDocument);

function validatePageDocument(
  document: { nodes: z.infer<typeof legacyPageNode>[] },
  context: z.RefinementCtx,
) {
  const nodes = new Map(document.nodes.map((node) => [node.id, node]));
  const roots = document.nodes.filter((node) => node.parentId === null);

  if (
    nodes.size !== document.nodes.length ||
    roots.length !== 1 ||
    roots[0]?.type !== 'rectangle'
  ) {
    context.addIssue({
      code: 'custom',
      message: 'Use unique elements and one page rectangle.',
    });
  }

  for (const node of document.nodes) {
    const ancestors = new Set([node.id]);
    let parentId = node.parentId;

    while (parentId !== null) {
      const parent = nodes.get(parentId);

      if (
        parent?.type !== 'rectangle' ||
        ancestors.has(parentId) ||
        ancestors.size > 12
      ) {
        context.addIssue({
          code: 'custom',
          message:
            'Elements must belong to a rectangle without circular or deeply nested relationships.',
        });
        break;
      }

      ancestors.add(parentId);
      parentId = parent.parentId;
    }
  }

  if (new TextEncoder().encode(JSON.stringify(document)).byteLength > 131072) {
    context.addIssue({
      code: 'custom',
      message: 'Keep this page under 128 KiB.',
    });
  }
}

const legacyPageReader = z.union([
  legacyPositionedPageDocument,
  legacyPageDocument
    .transform(
      (document): z.input<typeof legacyPositionedPageDocument> => ({
        version: 2 as const,
        nodes: document.nodes.map((node) => {
          const geometry = {
            id: node.id,
            parentId: node.parentId,
            x: 0,
            y: 0,
            width: {
              value:
                node.parentId === null
                  ? 1200
                  : node.type === 'container'
                    ? 600
                    : 240,
              unit: 'px' as const,
            },
            height: {
              value:
                node.parentId === null
                  ? 800
                  : node.type === 'container'
                    ? 200
                    : 64,
              unit: 'px' as const,
            },
          };

          if (node.type === 'text') {
            return {
              ...geometry,
              type: node.type,
              text: node.text,
              variant: node.variant,
            };
          }

          const emptyRoot =
            node.parentId === null && document.nodes.length === 1;

          return {
            ...geometry,
            type: 'rectangle' as const,
            layout:
              node.type === 'container' && !emptyRoot
                ? node.layout
                : ('free' as const),
            gap: {
              value:
                node.type === 'container' && !emptyRoot
                  ? { small: 8, medium: 16, large: 32 }[node.gap]
                  : 0,
              unit: 'px' as const,
            },
            padding: {
              value:
                node.type === 'container' && !emptyRoot
                  ? { small: 12, medium: 24, large: 40 }[node.padding]
                  : node.type === 'button'
                    ? 8
                    : 0,
              unit: 'px' as const,
            },
            text: node.type === 'button' ? node.label : '',
          };
        }),
      }),
    )
    .pipe(legacyPositionedPageDocument),
]);

const positionedPageAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('page'), pageId: z.uuid() }).strict(),
  z
    .object({
      type: z.literal('url'),
      url: z
        .string()
        .trim()
        .min(1)
        .max(2048)
        .refine((value) => {
          if (/^#[a-zA-Z0-9_-]+$/.test(value)) {
            return true;
          }

          try {
            return ['https:', 'http:', 'mailto:', 'tel:'].includes(
              new URL(value).protocol,
            );
          } catch {
            return false;
          }
        }, 'Use an https, http, email, telephone or section link.'),
    })
    .strict(),
]);
const presentation = {
  name: z.string().trim().min(1).max(100).optional(),
  appearance: positionedPageAppearance.optional(),
  action: positionedPageAction.optional(),
};
const positionedPageNode = z.discriminatedUnion('type', [
  legacyPageNode.options[0].extend({
    ...presentation,
    isGroup: z.boolean().optional(),
    sizing: z.enum(['fixed', 'content']).optional(),
  }),
  legacyPageNode.options[1].extend(presentation),
  legacyPageNode.options[2].extend(presentation),
]);
const currentPositionedPageDocument = z
  .object({
    version: z.literal(3),
    nodes: z.array(positionedPageNode).min(1).max(100),
  })
  .strict()
  .superRefine(validatePageDocument);
/** Reads every version 1 to 3 document as version 3. */
export const positionedPageDocument = z.union([
  currentPositionedPageDocument,
  legacyPageReader
    .transform((document) => ({
      ...document,
      version: 3 as const,
      nodes: document.nodes.map((node) =>
        node.parentId === null ? { ...node, sizing: 'content' as const } : node,
      ),
    }))
    .pipe(currentPositionedPageDocument),
]);
export type PositionedPageDocument = z.output<typeof positionedPageDocument>;
export type PositionedPageNode = z.infer<typeof positionedPageNode>;
export type PageLength = z.infer<typeof pageLength>;
