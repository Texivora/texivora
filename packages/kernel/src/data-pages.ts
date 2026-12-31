import {
  type GiveSource,
  givenValue,
  linkedNode,
  type ReadLink,
} from './linked-nodes';
import { mapActions } from './node-actions';
import {
  isValueLink,
  isValueSource,
  sourceLinks,
  type TextTemplate,
  textPieces,
  type ValueLink,
  type WordLink,
} from './page-links';
import {
  type ActiveState,
  type ResolvedStates,
  resolvePageStates,
  type StateData,
} from './page-states';
import {
  elementLinks,
  filledValues,
  nodeVariables,
  type PageAction,
  type PageDocument,
  type PageNode,
  repeatedVariable,
  shownRows,
} from './pages';
import {
  elementPage,
  elementPageAddress,
  type PluginNode,
} from './plugin-elements';
import { conditionReferences } from './state-condition';

/**
 * Pages drawn with their data, as published sites show them. Copies must be
 * expanded first; see `expandCopies`.
 */

/** What a variable holds on a published page. */
export type PageData = Omit<StateData, 'columns'> & {
  columns: readonly { key: string; type: string }[];
};

/**
 * What leads from an element to its item's own page: the collection each such
 * page is made for, and the collection each variable's rows are items of,
 * with the column that holds their addresses if the query returns it.
 */
export type ItemLinks = {
  pages: ReadonlyMap<string, string>;
  variables: ReadonlyMap<
    string,
    { collection: string; column: string | undefined }
  >;
  /** The item the drawn page is the page of, if it is made for items. */
  item?: { collection: string; slug: string } | undefined;
};

/** The most elements a page has once its lists are drawn. */
export const maximumDataNodes = 5000;

/** The index of a row a list does not have, which shows no values. */
const noRow = -1;

/** One row of a list an element is drawn in. */
type RowScope = {
  /** The elements drawn once for each row. */
  inside: ReadonlySet<string>;
  /** What sets this row's elements apart from other rows'. */
  suffix: string;
};

type Drawn = {
  rows: Readonly<Record<string, number>>;
  scopes: readonly RowScope[];
  states: ResolvedStates;
};

/** Every link and condition of an element, as the values they read. */
function nodeLinks(node: PageNode): Pick<ValueLink, 'variable' | 'column'>[] {
  const filled = filledValues(node);
  const links = 'links' in node ? node.links : {};
  const text = links && 'text' in links ? (links.text ?? []) : [];
  const values = [
    ...text.filter(isValueLink),
    links && 'image' in links && isValueLink(links.image)
      ? links.image
      : undefined,
    links && 'alt' in links ? links.alt : undefined,
    node.type === 'rectangle' ? node.links?.action : undefined,
    filled?.action,
    filled?.visible,
    ...elementLinks(node),
  ];

  return [
    ...values.flatMap((value) => (value ? [value] : [])),
    ...(node.states ?? []).flatMap((state) =>
      state.kind === 'custom' ? conditionReferences(state.condition) : [],
    ),
  ];
}

/** The variables a page shows data from or has conditions on, each once. */
export function pageDataVariables(document: PageDocument) {
  return [
    ...new Set(
      document.nodes.flatMap((node) => [
        ...nodeVariables(node),
        ...nodeLinks(node).map((link) => link.variable),
      ]),
    ),
  ];
}

/** The columns a page shows or checks, by the variable that holds them. */
export function pageDataColumns(document: PageDocument) {
  const columns = new Map<string, Set<string>>();

  for (const { variable, column } of document.nodes.flatMap(nodeLinks)) {
    columns.set(variable, (columns.get(variable) ?? new Set()).add(column));
  }

  return columns;
}

/**
 * Whether a page shows or checks a value its variables do not have:
 * `columns` lists the column keys of each variable the page can use.
 */
export function hasBrokenData(
  document: PageDocument,
  columns: ReadonlyMap<string, ReadonlySet<string>>,
) {
  return (
    pageDataVariables(document).some((variable) => !columns.has(variable)) ||
    document.nodes
      .flatMap(nodeLinks)
      .some((link) => !columns.get(link.variable)?.has(link.column))
  );
}

/**
 * A page as its data shows it: each list's design once for every row, with
 * the linked values written into the elements, and the state each one is in.
 * A variable missing from `data` has nothing to read yet, so its elements
 * keep their own values. `missing` says the page shows a required row that
 * does not exist, and `tooLarge` that its lists did not fit. `undecided` says
 * that nothing could tell whether an element shows, which is then left out: a
 * page that would hide something must not be published by guessing.
 */
export function dataPage(
  document: PageDocument,
  data: ReadonlyMap<string, PageData>,
  now?: Date,
  itemLinks?: ItemLinks,
  /** What plugins give. Sites have none, so theirs is known before. */
  give?: GiveSource,
): {
  document: PageDocument;
  states: ResolvedStates;
  missing: boolean;
  tooLarge: boolean;
  undecided: boolean;
} {
  const children = new Map<string | null, PageNode[]>();

  for (const node of document.nodes) {
    const siblings = children.get(node.parentId);

    if (siblings) {
      siblings.push(node);
    } else {
      children.set(node.parentId, [node]);
    }
  }

  const nodes: PageNode[] = [];
  const active = new Map<string, ActiveState>();
  // Where a link into a list leads from outside it: the first row.
  const first = new Map<string, string>();
  const drawnIds = new Set<string>();
  const scopesOf: Drawn['scopes'][] = [];
  let tooLarge = false;
  let undecided = false;

  function reader(rows: Drawn['rows']): ReadLink {
    return (link) => {
      const variable = data.get(link.variable);
      const index =
        variable?.columns.findIndex((column) => column.key === link.column) ??
        -1;
      const column = variable?.columns[index];
      const row = rows[link.variable] ?? 0;

      if (!variable || !column || row === noRow) {
        return undefined;
      }

      // A row that does not exist has no value, never the design's words.
      return { value: variable.rows[row]?.[index] ?? null, type: column.type };
    };
  }

  /** Whether an element shows, or undefined if nothing can tell. */
  function isShown(node: PageNode, read: ReadLink) {
    if (!node.visible) {
      return true;
    }

    if (
      sourceLinks(node.visible).some(
        (link) => !isValueLink(link) || !data.has(link.variable),
      )
    ) {
      return undefined;
    }

    if (!isValueSource(node.visible)) {
      return read(node.visible)?.value === true;
    }

    let isAnswered = give !== undefined;

    // One that it looks at can also be of a plugin that is gone.
    const given = givenValue(node.visible, read, (source, input) => {
      const answer = give?.(source, input);
      isAnswered &&= answer !== undefined;

      return answer;
    });

    return isAnswered ? given?.cell?.value === true : undefined;
  }

  /**
   * The address of the item an element shows, for a page made for items of
   * `collection`: its innermost list's row, or the one item its own contents
   * show, or else the page's own item. An item whose query leaves its address
   * out has none, rather than another item's.
   */
  function shownItem(node: PageNode, collection: string, rows: Drawn['rows']) {
    const variable = [
      ...Object.keys(rows).reverse(),
      ...subtree(node)
        .flatMap(nodeVariables)
        .filter((id) => data.get(id)?.shape === 'one'),
    ].find((id) => itemLinks?.variables.get(id)?.collection === collection);

    if (variable === undefined) {
      return itemLinks?.item?.collection === collection
        ? itemLinks.item.slug
        : undefined;
    }

    const column = itemLinks?.variables.get(variable)?.column;
    const value = column && reader(rows)({ variable, column })?.value;

    return typeof value === 'string' && value ? value : undefined;
  }

  function subtree(node: PageNode): PageNode[] {
    return [node, ...(children.get(node.id) ?? []).flatMap(subtree)];
  }

  function scopedId(id: string, scopes: Drawn['scopes']) {
    const scope = scopes.findLast((item) => item.inside.has(id));

    return scope ? `${id}${scope.suffix}` : id;
  }

  function drawList(
    node: PageNode,
    variable: string,
    drawn: Drawn,
    passed?: PageAction,
  ) {
    const state = drawn.states.active.get(node.id);
    const contents = (children.get(node.id) ?? []).flatMap(subtree);
    const inside = new Set(contents.map((item) => item.id));
    // Only custom states differ between rows.
    const varies = contents.some((item) =>
      item.states?.some((item) => item.kind === 'custom'),
    );
    const outer = drawn.scopes.at(-1)?.suffix ?? '';

    function drawRow(index: number, position: number) {
      const rows = { ...drawn.rows, [variable]: index };
      const row: Drawn = {
        rows,
        scopes: [...drawn.scopes, { inside, suffix: `${outer}-r${position}` }],
        states: varies
          ? resolvePageStates(document, data, rows, undefined, now)
          : drawn.states,
      };

      for (const child of children.get(node.id) ?? []) {
        draw(child, row, passed);
      }
    }

    if (
      state?.kind === 'empty' ||
      state?.kind === 'loading' ||
      state?.kind === 'error'
    ) {
      // A fallback design shows once, without a row's values.
      if (state.designed) {
        drawRow(noRow, 0);
      }

      return;
    }

    const found = data.get(variable)?.rows.length;
    const count = found && shownRows(node, found);

    if (count === undefined) {
      drawRow(noRow, 0);

      return;
    }

    for (let index = 0; index < count && !tooLarge; index += 1) {
      drawRow(index, index);
    }
  }

  /** `passed` is the link a list hands to each of its rows. */
  function draw(node: PageNode, drawn: Drawn, passed?: PageAction) {
    if (
      node.showIn &&
      !node.showIn.states.includes(
        drawn.states.active.get(node.showIn.owner)?.id ?? 'ready',
      )
    ) {
      return;
    }

    const read = reader(drawn.rows);
    const visible = filledValues(node)?.visible;
    const cell = visible && read(visible);

    // An element its data hides takes no space in any size.
    if (cell && cell.value !== true) {
      return;
    }

    const shows = isShown(node, read);

    if (!shows) {
      undecided ||= shows === undefined;

      return;
    }

    if (nodes.length >= maximumDataNodes) {
      tooLarge = true;

      return;
    }

    const id = scopedId(node.id, drawn.scopes);
    const {
      showIn: _,
      states: __,
      filled: ___,
      visible: ____,
      links,
      ...shown
    } = linkedNode(node, read, give) as PageNode & {
      filled?: unknown;
      links?: { text?: TextTemplate };
    };
    // Only links on words are left to draw; the rest is in place.
    const pieces = textPieces(links?.text);

    scopesOf.push(drawn.scopes);

    /** Words that lead to an item's page, with the item they are shown for. */
    function itemLink(piece: string | WordLink) {
      if (typeof piece === 'string' || piece.action.type !== 'navigate') {
        return piece;
      }

      const collection = itemLinks?.pages.get(piece.action.pageId);
      const item = collection && shownItem(node, collection, drawn.rows);

      return item ? { ...piece, action: { ...piece.action, item } } : piece;
    }

    /** The same for what an element of a plugin opens. */
    function withItems(props: NonNullable<PluginNode['props']>) {
      return Object.fromEntries(
        Object.entries(props).map(([name, value]) => {
          const page =
            typeof value === 'string' ? elementPage(value) : undefined;
          const collection = page && itemLinks?.pages.get(page.pageId);
          const item = collection && shownItem(node, collection, drawn.rows);

          return [name, item ? elementPageAddress(page.pageId, item) : value];
        }),
      );
    }

    if (shown.type === 'plugin' && shown.props) {
      shown.props = withItems(shown.props);
    }

    const list = repeatedVariable(node);
    let rowAction: PageAction | undefined;

    if (passed && !shown.action) {
      shown.action = passed;
    }

    if (shown.action?.type === 'navigate') {
      const collection = itemLinks?.pages.get(shown.action.pageId);

      // A list has no item of its own, so each of its rows takes the link.
      if (
        collection &&
        list &&
        itemLinks?.variables.get(list)?.collection === collection
      ) {
        rowAction = shown.action;
        delete shown.action;
      } else {
        const item = collection && shownItem(node, collection, drawn.rows);

        if (item) {
          shown.action = { ...shown.action, item };
        }
      }
    }

    nodes.push({
      ...shown,
      ...(pieces && { links: { text: pieces.map(itemLink) } }),
      id,
      parentId: node.parentId && scopedId(node.parentId, drawn.scopes),
    } as PageNode);
    drawnIds.add(id);

    if (!first.has(node.id)) {
      first.set(node.id, id);
    }

    const state = drawn.states.active.get(node.id);

    if (state) {
      active.set(id, state);
    }

    if (list) {
      drawList(node, list, drawn, rowAction);

      return;
    }

    for (const child of children.get(node.id) ?? []) {
      draw(child, drawn);
    }
  }

  const states = resolvePageStates(document, data, {}, undefined, now);

  for (const root of children.get(null) ?? []) {
    draw(root, { rows: {}, scopes: [], states });
  }

  // A link to a section leads to the one drawn beside it, in the same row.
  const linked = nodes.map((node, index) =>
    mapActions(node, (action) => {
      if (action.type !== 'scrollTo') {
        return action;
      }

      const scoped = scopedId(action.nodeId, scopesOf[index]!);
      const nodeId = drawnIds.has(scoped) ? scoped : first.get(action.nodeId);

      return nodeId ? { ...action, nodeId } : action;
    }),
  );

  return {
    document: { ...document, nodes: linked },
    states: { active, fallback: states.fallback },
    missing: states.fallback === 'notFound',
    tooLarge,
    undecided,
  };
}
