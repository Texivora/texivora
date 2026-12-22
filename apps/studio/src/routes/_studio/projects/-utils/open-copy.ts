import {
  type BaseSizeClass,
  type Component,
  type ComponentProp,
  type CopyNode,
  expandCopy,
  type PageDocument,
  type PageNode,
  type PropValue,
  resolveNode,
  type SizeClass,
} from '@texivora/kernel';
import { dequal } from 'dequal';
import { showPropNames } from './prop-names';
import { editInSizeClass } from './size-overrides';

/** A copy whose elements are edited in place, as part of its page. */
export type OpenCopy = {
  copy: CopyNode;
  component: Component;
  /** The page as it is stored, holding the copy itself. */
  page: PageDocument;
  /** The page with the copy's own elements in the copy's place. */
  document: PageDocument;
};

export type OpenCopyEdit = {
  page: PageDocument;
  /** The component's main design, when the edit changed it. */
  design?: PageDocument;
  /** What new elements of the design are called on the page. */
  ids: ReadonlyMap<string, string>;
};

function rootOf(design: PageDocument) {
  return design.nodes.find((node) => node.parentId === null)!;
}

/** What a copy calls an element of its component's design on its page. */
export function copyElementId(
  copy: CopyNode,
  design: PageDocument,
  id: string,
): string {
  return id === rootOf(design).id && !copy.fill?.list
    ? copy.id
    : `${copy.id}-${id}`;
}

/** The copy that holds the selected elements, unless it is selected too. */
export function selectedInside(document: PageDocument, ids: string[]) {
  return document.nodes.find(
    (node): node is CopyNode =>
      node.type === 'component' &&
      !ids.includes(node.id) &&
      ids.some((id) => id.startsWith(`${node.id}-`)),
  );
}

/** Puts a copy's elements on its page, in one size class. */
export function openCopy(
  page: PageDocument,
  copy: CopyNode,
  component: Component,
  size: SizeClass,
  base: BaseSizeClass,
): OpenCopy {
  const named = showPropNames(
    { ...page, nodes: [copy] },
    [component],
    component,
  );
  const { box, nodes } = expandCopy(
    named.document.nodes[0] as CopyNode,
    named.components[0]!,
  );
  const bindings = new Map(
    component.design.nodes.map((node) => [
      copyElementId(copy, component.design, node.id),
      node.bind,
    ]),
  );
  // Bindings tell values from the design's own words when edits come back.
  const inside = nodes.map((node) => {
    const bind = bindings.get(node.id);

    return { ...resolveNode(node, size, base), ...(bind && { bind }) };
  });

  return {
    copy,
    component,
    page,
    document: {
      ...page,
      nodes: page.nodes.flatMap((node) =>
        node.id === copy.id
          ? [resolveNode(box, size, base), ...inside]
          : [node],
      ),
    },
  };
}

/**
 * A copy with its own value for a prop. A cleared text, or the prop's
 * default, leaves it without one.
 */
export function withCopyValue(
  copy: CopyNode,
  prop: ComponentProp | undefined,
  id: string,
  value: PropValue | null,
): CopyNode {
  const { [id]: _, ...others } = copy.props ?? {};
  const inherits =
    value === null ||
    (value === '' && !prop?.default) ||
    dequal(value, prop?.default);

  return { ...copy, props: inherits ? others : { ...others, [id]: value } };
}

/** The IDs of the elements inside another. */
function insideOf(nodes: readonly PageNode[], id: string) {
  const parents = new Map(nodes.map((node) => [node.id, node.parentId]));

  return new Set(
    nodes.flatMap((node) => {
      let parent = node.parentId;

      while (parent && parent !== id) {
        parent = parents.get(parent) ?? null;
      }

      return parent === id ? [node.id] : [];
    }),
  );
}

/**
 * Takes an edit made to a page with a copy open apart: changes to the copy's
 * elements go to its component's design, values typed into its props go to
 * the copy, and everything else stays on the page. Returns why not when an
 * edit cannot be made there.
 */
export function editOpenCopy(
  open: OpenCopy,
  edited: PageDocument,
  size: SizeClass,
  base: BaseSizeClass,
): OpenCopyEdit | string {
  const { component, page, document } = open;
  const { design } = component;
  const root = rootOf(design);
  const prefix = `${open.copy.id}-`;
  const before = new Map(document.nodes.map((node) => [node.id, node]));
  const within = insideOf(document.nodes, open.copy.id);
  const inside = insideOf(edited.nodes, open.copy.id);
  const ids = new Map<string, string>();
  const stored = new Map(
    design.nodes.map((node) => [
      node.id,
      size === base ? node : resolveNode(node, size, base),
    ]),
  );
  let copy = open.copy;

  /** Names the design's elements and states as the design does. */
  function restore<T>(value: T): T {
    return value === undefined
      ? value
      : JSON.parse(
          JSON.stringify(value)
            .replaceAll(prefix, '')
            .replaceAll(`"${copy.id}"`, `"${root.id}"`),
        );
  }

  function setValue(id: string, value: PropValue) {
    // A mapped prop's value comes from its data.
    if (!copy.fill?.props[id]) {
      const prop = component.props.find((item) => item.id === id);

      copy = withCopyValue(copy, prop, id, value);
    }
  }

  /** An element of the design with what changed on the page. */
  function changed(node: PageNode, previous: PageNode) {
    const id = node.id.slice(prefix.length);
    const next: Record<string, unknown> = { ...stored.get(id)! };
    const from = previous as Record<string, unknown>;
    const bind = previous.bind;

    for (const [key, value] of Object.entries({
      ...Object.fromEntries(
        Object.keys(previous).map((name) => [name, undefined]),
      ),
      ...node,
    })) {
      if (key === 'filled' || dequal(value, from[key])) {
        continue;
      }

      if (key === 'text' && bind?.text) {
        setValue(bind.text, String(value));
      } else if (key === 'hidden' && bind?.visible) {
        setValue(bind.visible, !value);
      } else if (key === 'assetId' && bind?.link) {
        setValue(bind.link, { type: 'asset', assetId: String(value) });
      } else if (
        (key === 'links' && (bind?.text || bind?.link)) ||
        (key === 'action' && bind?.link)
      ) {
      } else if (value === undefined) {
        delete next[key];
      } else {
        next[key] = restore(value);
      }
    }

    return next as PageNode;
  }

  /** An element new to the design. A bound text's words are its prop's. */
  function added(node: PageNode) {
    const { filled: _, ...own } = restore(node) as PageNode & {
      filled?: unknown;
    };

    ids.set(node.id, `${prefix}${own.id}`);

    if (own.bind?.text && 'text' in own) {
      const { links: __, ...text } = own;

      return { ...text, text: '' } as PageNode;
    }

    return own as PageNode;
  }

  const nodes = copy.fill?.list ? [] : [stored.get(root.id)!];

  for (const node of edited.nodes) {
    const previous = before.get(node.id);

    if (previous && within.has(node.id) !== inside.has(node.id)) {
      return 'Elements cannot move into or out of a component. Copy and place them there instead.';
    }

    if (inside.has(node.id)) {
      nodes.push(previous ? changed(node, previous) : added(node));
    }
  }

  if (!nodes.some((node) => node.id === root.id)) {
    return 'A component keeps its container. Delete the component from the page instead.';
  }

  const next = {
    ...design,
    nodes: nodes.map((node) =>
      node.id === root.id ? { ...node, parentId: null } : node,
    ),
  };
  const shown = { ...design, nodes: [...stored.values()] };
  const written = dequal(next.nodes, shown.nodes)
    ? undefined
    : editInSizeClass(
        { ...design, adapt: false },
        { ...shown, adapt: false },
        { ...next, adapt: false },
        size,
        base,
      );

  if (written && !written.document) {
    return written.error;
  }

  const { adapt: _, ...saved } = written?.document ?? design;

  return {
    ids,
    page: {
      ...edited,
      nodes: edited.nodes.flatMap((node) => {
        if (inside.has(node.id)) {
          return [];
        }

        return node.id === copy.id
          ? [copy]
          : [page.nodes.find((item) => dequal(item, node)) ?? node];
      }),
    },
    ...(written && {
      design: {
        ...saved,
        ...(design.adapt !== undefined && { adapt: design.adapt }),
      } as PageDocument,
    }),
  };
}
