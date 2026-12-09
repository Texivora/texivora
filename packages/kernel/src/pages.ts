import { z } from 'zod';
import { legacyPageDocument } from './legacy-pages';

export const pageLength = z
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

const color = z.string().regex(/^(?:#[0-9a-fA-F]{3,8}|transparent)$/);
export const pageAppearance = z
  .object({
    fill: color.optional(),
    color: color.optional(),
    borderColor: color.optional(),
    borderWidth: z.number().min(0).max(100).optional(),
    radius: z.number().min(0).max(10000).optional(),
    opacity: z.number().min(0).max(1).optional(),
    fontFamily: z
      .enum([
        'sans-serif',
        'serif',
        'monospace',
        'Arial',
        'Georgia',
        'Verdana',
        'Trebuchet MS',
      ])
      .optional(),
    fontSize: z.number().min(1).max(1000).optional(),
    fontWeight: z
      .enum(['300', '400', '500', '600', '700', '800', '900'])
      .optional(),
    lineHeight: z.number().min(0.5).max(5).optional(),
    textAlign: z.enum(['left', 'center', 'right', 'justify']).optional(),
  })
  .strict();
export const pageAction = z.discriminatedUnion('type', [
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
  appearance: pageAppearance.optional(),
  action: pageAction.optional(),
};
export const pageNode = z.discriminatedUnion('type', [
  legacyPageNode.options[0].extend({
    ...presentation,
    isGroup: z.boolean().optional(),
    sizing: z.enum(['fixed', 'content']).optional(),
  }),
  legacyPageNode.options[1].extend(presentation),
  legacyPageNode.options[2].extend(presentation),
]);
export const positionedPageDocument = z
  .object({
    version: z.literal(3),
    nodes: z.array(pageNode).min(1).max(100),
  })
  .strict()
  .superRefine(validatePageDocument);
export const pageDocument = z.union([
  positionedPageDocument,
  legacyPageReader
    .transform((document) => ({
      ...document,
      version: 3 as const,
      nodes: document.nodes.map((node) =>
        node.parentId === null ? { ...node, sizing: 'content' as const } : node,
      ),
    }))
    .pipe(positionedPageDocument),
]);
export const pageName = z
  .string()
  .trim()
  .min(1, 'Enter a page name.')
  .max(100, 'Use 100 characters or fewer.');
export type PageDocument = z.output<typeof pageDocument>;
export type PageNode = z.infer<typeof pageNode>;
export type PageLength = z.infer<typeof pageLength>;

export function createPageDocument() {
  return positionedPageDocument.parse({
    version: 3,
    nodes: [
      {
        id: 'root',
        parentId: null,
        type: 'rectangle',
        x: 0,
        y: 0,
        width: { value: 1200, unit: 'px' },
        height: { value: 800, unit: 'px' },
        layout: 'free',
        gap: { value: 0, unit: 'px' },
        padding: { value: 0, unit: 'px' },
        text: '',
        sizing: 'content',
      },
    ],
  });
}

export function supportsPages(type: string) {
  return type === 'application' || type === 'static-site';
}
