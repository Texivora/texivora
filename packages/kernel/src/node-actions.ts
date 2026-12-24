import { isWordLink, joinedWords, type TextTemplate } from './page-links';
import type { PageAction, PageNode } from './pages';

function textOf(node: PageNode): TextTemplate | undefined {
  return node.type === 'text' || node.type === 'rectangle'
    ? node.links?.text
    : undefined;
}

/** What an element opens: its own action, then those of words in its text. */
export function nodeActions(node: PageNode): PageAction[] {
  return [
    ...(node.action ? [node.action] : []),
    ...(textOf(node) ?? []).filter(isWordLink).map((part) => part.action),
  ];
}

/**
 * An element with each of its actions changed. Without an action, an element
 * opens nothing and linked words are only words.
 */
export function mapActions(
  node: PageNode,
  change: (action: PageAction) => PageAction | undefined,
): PageNode {
  const { action: own, ...rest } = node;
  const action = own && change(own);
  const changed = (own ? { ...rest, ...(action && { action }) } : node) as
    | PageNode
    | Extract<PageNode, { type: 'text' }>;
  const template = textOf(changed);

  if (!template?.some(isWordLink)) {
    return changed;
  }

  const parts = joinedWords<Exclude<TextTemplate[number], string>>(
    template.map((part) => {
      if (!isWordLink(part)) {
        return part;
      }

      const next = change(part.action);

      return next ? { ...part, action: next } : part.words;
    }),
  );
  const links = 'links' in changed ? changed.links : undefined;

  if (parts.some((part) => typeof part !== 'string')) {
    return { ...changed, links: { ...links, text: parts } } as PageNode;
  }

  // Only words are left, which are the element's own.
  const { text: _, ...others } = (links ?? {}) as { text?: TextTemplate };

  return {
    ...changed,
    text: parts.join(''),
    links: Object.keys(others).length > 0 ? others : undefined,
  } as PageNode;
}
