import { z } from 'zod';
import {
  type Component,
  type ComponentProp,
  nodeTemplate,
  textProps,
} from './components';
import { isWordLink, joinedWords, type TextTemplate } from './page-links';
import type { CopyNode, PageDocument, PageNode, PropValue } from './pages';

/** The part of a page that something is in, such as its header. */
type Section = { id: string; name: string };

/** Some of a text. `value` comes from data, so nobody writes it here. */
export type ContentPiece = {
  kind: 'words' | 'link' | 'value';
  words: string;
  /** Whether someone locked these words, though others beside them can change. */
  isLocked?: boolean;
};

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
  | {
      kind: 'text';
      pieces: ContentPiece[];
      /** Without words it would be a box, where nobody writes. */
      isRequired?: boolean;
    }
  | {
      kind: 'image';
      assetId?: string | undefined;
      /** Without one, nobody describes it here. */
      alt?: string;
      /** Whether only its description can change. */
      isLocked?: boolean;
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

/** Whether an image shows a prop. Others open what it leads to. */
function showsAsImage({ nodes }: Component['design'], { id }: ComponentProp) {
  return nodes.some((node) => node.type === 'image' && node.bind?.link === id);
}

/** What a text says in the design of its component, without this prop. */
function designWords({ design }: Component, { id }: ComponentProp) {
  const texts = design.nodes.filter((node) =>
    textProps(node).some(({ prop }) => prop === id),
  );
  const own = texts.find((node) => nodeTemplate(node)?.length === 1);

  if (texts.length === 0) {
    return undefined;
  }

  return own && 'text' in own ? own.text : '';
}

/** What a prop says or shows. One without a value is what its place takes. */
function propContent(
  component: Component,
  prop: ComponentProp,
  value: PropValue | null,
) {
  const words = value === null ? designWords(component, prop) : value;

  if (typeof words === 'string') {
    const pieces: ContentPiece[] = [{ kind: 'words', words }];

    return { kind: 'text' as const, pieces };
  }

  if (!showsAsImage(component.design, prop)) {
    return undefined;
  }

  if (value === null) {
    return { kind: 'image' as const };
  }

  // Another one is a switch, or an address.
  return typeof value === 'object' && value.type === 'asset'
    ? { kind: 'image' as const, assetId: value.assetId }
    : undefined;
}

/** The props of a copy that hold words or an image which it has itself. */
function copyContents(
  node: CopyNode,
  components: readonly Component[],
): PageContent[] {
  const component = components.find(({ id }) => id === node.component);

  if (!component) {
    return [];
  }

  return component.props.flatMap((prop) => {
    const content = propContent(
      component,
      prop,
      node.props?.[prop.id] ?? prop.default,
    );

    // Its data can give it another value.
    return content && node.fill?.props[prop.id] === undefined
      ? [
          {
            id: propContentId(node, prop.id),
            label: `${node.name ?? component.name}: ${prop.name}`,
            ...content,
          },
        ]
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
              ...(node.type === 'rectangle' && { isRequired: true }),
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
  return kind !== 'value' && words.trim() !== '';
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

/** What is missing in a text, if anything. */
export function missingWords(
  { pieces, isRequired }: Extract<PageContent, { kind: 'text' }>,
  words: readonly string[],
): string | undefined {
  const written = pieces.map((piece, index) => ({
    ...piece,
    words: words[index] ?? '',
  }));

  // Without words there is nothing to press.
  if (written.some((piece) => piece.kind === 'link' && !isWritten(piece))) {
    return 'A link needs some words.';
  }

  return isRequired && !written.some(isWritten)
    ? 'This needs some words.'
    : undefined;
}

/** Whether a change is about this place, and has all that it needs. */
function fits(content: PageContent, change: ContentChange) {
  return (
    content.id === change.id &&
    (content.kind === 'text'
      ? change.kind === 'text' &&
        change.words.length === content.pieces.length &&
        !missingWords(content, change.words)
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
