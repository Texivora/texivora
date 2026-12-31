import { z } from 'zod';
import { type Component, nodeTemplate } from './components';
import { isWordLink, joinedWords, type TextTemplate } from './page-links';
import type { CopyNode, PageDocument, PageNode } from './pages';

/** The part of a page that something is in, such as its header. */
type Section = { id: string; name: string };

/** Some of a text. `value` comes from data, so nobody writes it here. */
export type ContentPiece = { kind: 'words' | 'link' | 'value'; words: string };

/**
 * What a page says or shows in one place, for people who change that and not
 * how it looks.
 */
export type PageContent = {
  id: string;
  label: string;
  /** Without one, it is on the page itself. */
  section?: Section;
} & (
  | { kind: 'text'; pieces: ContentPiece[] }
  | {
      kind: 'image';
      assetId?: string | undefined;
      /** Without one, it is described elsewhere. */
      alt?: string;
    }
);

const contentId = z.string().min(1).max(200);

/** What someone wrote or chose in one of those places. */
export const contentChange = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('text'),
    id: contentId,
    /** One for each piece. Those of a value count for nothing. */
    words: z.array(z.string().max(2000)).min(1).max(40),
  }),
  z.strictObject({
    kind: z.literal('image'),
    id: contentId,
    assetId: z.uuid(),
    alt: z.string().trim().max(500).optional(),
  }),
]);
export type ContentChange = z.infer<typeof contentChange>;

const usualNames = {
  heading: 'Heading',
  paragraph: 'Text',
  rectangle: 'Label',
  image: 'Image',
  component: 'Component',
} as const;

function piecesOf(node: PageNode): ContentPiece[] {
  const parts: TextTemplate =
    nodeTemplate(node) ?? ('text' in node ? [node.text] : []);

  return parts.map((part) => {
    if (typeof part === 'string') {
      return { kind: 'words', words: part };
    }

    return isWordLink(part)
      ? { kind: 'link', words: part.words }
      : { kind: 'value', words: '' };
  });
}

/** Names one prop of a copy, as an element's ID names an element. */
function propContentId(node: CopyNode, prop: string) {
  return `${node.id}/${prop}`;
}

/** The props of a copy that hold words or an image which it has itself. */
function copyContents(
  node: CopyNode,
  components: readonly Component[],
): PageContent[] {
  const component = components.find(({ id }) => id === node.component);
  const name = node.name ?? component?.name ?? usualNames.component;

  return (component?.props ?? []).flatMap((prop): PageContent[] => {
    const value = node.props?.[prop.id] ?? prop.default;
    const content = {
      id: propContentId(node, prop.id),
      label: `${name}: ${prop.name}`,
    };

    // Its data gives it another value.
    if (node.fill?.props[prop.id] !== undefined) {
      return [];
    }

    if (typeof value === 'string') {
      return [
        { ...content, kind: 'text', pieces: [{ kind: 'words', words: value }] },
      ];
    }

    return typeof value === 'object' && value?.type === 'asset'
      ? [{ ...content, kind: 'image', assetId: value.assetId }]
      : [];
  });
}

function nodeContents(
  node: PageNode,
  components: readonly Component[],
): PageContent[] {
  const { id } = node;

  switch (node.type) {
    case 'text':

    case 'rectangle': {
      const pieces = piecesOf(node);
      // Most boxes say nothing, and are not there to be written in.
      const isBox = node.type === 'rectangle' && !pieces.some(isWritten);

      return isBox || pieces.every(({ kind }) => kind === 'value')
        ? []
        : [
            {
              id,
              kind: 'text',
              label:
                node.name ??
                usualNames[node.type === 'text' ? node.variant : 'rectangle'],
              pieces,
            },
          ];
    }

    case 'image':
      return node.links?.image
        ? []
        : [
            {
              id,
              kind: 'image',
              label: node.name ?? usualNames.image,
              assetId: node.assetId,
              ...(!node.links?.alt && { alt: node.alt }),
            },
          ];
    case 'component':
      return copyContents(node, components);
    default:
      return [];
  }
}

function isWritten({ kind, words }: ContentPiece) {
  return kind !== 'value' && words !== '';
}

/**
 * The words and images of a page in the order of its elements, apart from
 * those that come from data and those that nobody sees.
 */
export function pageContents(
  { nodes }: Pick<PageDocument, 'nodes'>,
  components: readonly Component[],
): PageContent[] {
  function contentsIn(parentId: string, section?: Section): PageContent[] {
    return nodes
      .filter((node) => node.parentId === parentId && !node.hidden)
      .flatMap((node) => [
        ...nodeContents(node, components).map((content) => ({
          ...content,
          ...(section && { section }),
        })),
        ...contentsIn(node.id, section ?? { id: node.id, name: nameOf(node) }),
      ]);
  }

  function nameOf(node: PageNode): string {
    const title = nodes.find(
      (item) =>
        item.type === 'text' &&
        item.variant === 'heading' &&
        isInside(item, node.id),
    );

    return (
      node.name ??
      (title &&
        piecesOf(title)
          .map(({ words }) => words)
          .join('')
          .trim()
          .slice(0, 60)) ??
      ''
    );
  }

  function isInside({ parentId }: PageNode, id: string): boolean {
    const parent = nodes.find((node) => node.id === parentId);

    return parent !== undefined && (parent.id === id || isInside(parent, id));
  }

  const root = nodes.find(({ parentId }) => parentId === null);

  return root ? contentsIn(root.id) : [];
}

/** A text with these words, in which links and values stay where they are. */
function withWords<Node extends Extract<PageNode, { text: string }>>(
  node: Node,
  words: readonly string[],
): Node {
  const template = nodeTemplate(node);

  if (!template) {
    return { ...node, text: words[0]! };
  }

  const parts = joinedWords(
    template.map((part, index) => {
      if (typeof part === 'string') {
        return words[index]!;
      }

      return isWordLink(part) ? { ...part, words: words[index]! } : part;
    }),
  );
  // What shows without its values is only for whoever designs it.
  const isPlain = parts.every(
    (part) => typeof part === 'string' || isWordLink(part),
  );

  if (parts.every((part) => typeof part === 'string')) {
    const { text: _, ...links } = node.links ?? {};

    return { ...node, text: parts.join(''), links };
  }

  return {
    ...node,
    ...(isPlain && {
      text: parts
        .map((part) => (typeof part === 'string' ? part : part.words))
        .join('')
        .slice(0, 2000),
    }),
    links: { ...node.links, text: parts },
  };
}

function changedNode(node: PageNode, change: ContentChange): PageNode {
  switch (node.type) {
    case 'text':
    case 'rectangle':
      return change.kind === 'text' ? withWords(node, change.words) : node;
    case 'image':
      return change.kind === 'image'
        ? {
            ...node,
            assetId: change.assetId,
            alt: node.links?.alt ? node.alt : (change.alt ?? node.alt),
          }
        : node;

    case 'component': {
      const prop = change.id.slice(node.id.length + 1);

      return {
        ...node,
        props: {
          ...node.props,
          [prop]:
            change.kind === 'text'
              ? change.words[0]!
              : { type: 'asset', assetId: change.assetId },
        },
      };
    }

    default:
      return node;
  }
}

/** Whether a change is about this place, and has all that it needs. */
function fits(content: PageContent, change: ContentChange) {
  return (
    content.id === change.id &&
    (content.kind === 'text'
      ? change.kind === 'text' &&
        change.words.length === content.pieces.length &&
        // Without words there is nothing to press.
        content.pieces.every(
          ({ kind }, index) =>
            kind !== 'link' || change.words[index]!.trim() !== '',
        )
      : change.kind === 'image')
  );
}

/**
 * The page with other words and images, and nothing else changed. There is none
 * when a change is about something that isn't one of its contents.
 */
export function withPageContents<Document extends Pick<PageDocument, 'nodes'>>(
  document: Document,
  components: readonly Component[],
  changes: readonly ContentChange[],
): Document | undefined {
  const contents = pageContents(document, components);

  return changes.every((change) =>
    contents.some((content) => fits(content, change)),
  )
    ? {
        ...document,
        nodes: document.nodes.map((node) =>
          changes
            .filter(({ id }) => id.split('/')[0] === node.id)
            .reduce(changedNode, node),
        ),
      }
    : undefined;
}
