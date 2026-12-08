import { z } from 'zod';

const nodeId = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const spacing = z.enum(['small', 'medium', 'large']);
const legacyNode = z.discriminatedUnion('type', [
  z
    .object({
      id: nodeId,
      parentId: nodeId.nullable(),
      type: z.literal('container'),
      layout: z.enum(['vertical', 'horizontal']),
      gap: spacing,
      padding: spacing,
    })
    .strict(),
  z
    .object({
      id: nodeId,
      parentId: nodeId,
      type: z.literal('text'),
      text: z.string().max(2000),
      variant: z.enum(['heading', 'paragraph']),
    })
    .strict(),
  z
    .object({
      id: nodeId,
      parentId: nodeId,
      type: z.literal('button'),
      label: z.string().max(120),
    })
    .strict(),
]);

export const legacyPageDocument = z
  .object({ version: z.literal(1), nodes: z.array(legacyNode).min(1).max(100) })
  .strict()
  .superRefine((document, context) => {
    const nodes = new Map(document.nodes.map((node) => [node.id, node]));
    const roots = document.nodes.filter((node) => node.parentId === null);

    if (
      nodes.size !== document.nodes.length ||
      roots.length !== 1 ||
      roots[0]?.type !== 'container'
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Use unique elements and one root container.',
      });
    }

    for (const node of document.nodes) {
      const ancestors = new Set([node.id]);
      let parentId = node.parentId;

      while (parentId !== null) {
        const parent = nodes.get(parentId);

        if (
          !parent ||
          parent.type !== 'container' ||
          ancestors.has(parentId) ||
          ancestors.size > 12
        ) {
          context.addIssue({
            code: 'custom',
            message:
              'Elements must belong to a container without circular or deeply nested relationships.',
          });
          break;
        }

        ancestors.add(parentId);
        parentId = parent.parentId;
      }
    }

    if (new TextEncoder().encode(JSON.stringify(document)).byteLength > 65536) {
      context.addIssue({
        code: 'custom',
        message: 'Keep this page under 64 KiB.',
      });
    }
  });
