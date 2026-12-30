import type { PageElement } from '@texivora/editor-plugin/elements';
import {
  anchoredPosition,
  type CollectionField,
  type Component,
  emptyLayout,
  type IconRef,
  isShape,
  type PageDocument,
  type PageLayout,
  type PageNode,
  type PagePosition,
  placedGeometry,
  withoutPosition,
} from '@texivora/kernel';
import type { QueryCollection } from '@texivora/queries';
import { selectionRoots } from './selection';

export type LayerBox = { x: number; y: number; width: number; height: number };

export type LayerBounds = Record<string, LayerBox>;

/**
 * A box measured on a zoomed canvas, to the nearest half pixel, so the noise
 * of scaling never ends up in a stored position.
 */
export function snappedBox(box: LayerBox): LayerBox {
  const snap = (value: number) => Math.round(value * 2) / 2;

  return {
    x: snap(box.x),
    y: snap(box.y),
    width: snap(box.width),
    height: snap(box.height),
  };
}

/** Whether a node lays its children out freely rather than as a stack. */
export function isFree(node: PageNode | undefined) {
  return node?.type === 'rectangle' && node.layout.direction === 'free';
}

/**
 * A node moved to a box measured against its new parent, with a fixed size:
 * placed at the box in a free parent, flowing in a stack.
 */
export function placeNode(
  node: PageNode,
  parent: PageNode | undefined,
  box: LayerBox,
): PageNode {
  const geometry = placedGeometry({
    ...box,
    x: Math.max(0, box.x),
    y: Math.max(0, box.y),
  });

  return isFree(parent)
    ? { ...node, ...geometry }
    : {
        ...withoutPosition(node),
        width: geometry.width,
        height: geometry.height,
      };
}

/** How close, in logical pixels, an element's center counts as centered. */
const centerTolerance = 8;

/** The insets an element spanning its parent may keep on each side. */
const stretchInset = 48;

/**
 * The horizontal pin an element gets from where it sits in its parent, so it
 * stays there as the page's width changes: centered elements to the center,
 * ones near the right edge to the right, and ones spanning the width to both
 * sides. Only the default left pin is inferred; a pin the owner chose stays.
 */
export function inferredHorizontalPin(
  current: PagePosition['horizontal'] | undefined,
  box: LayerBox,
  parentWidth: number,
): PagePosition['horizontal'] {
  if ((current ?? 'left') !== 'left' || parentWidth <= 0) {
    return current ?? 'left';
  }

  const right = parentWidth - box.x - box.width;

  // Spanning the width wins over being centered, which such elements are too.
  if (
    box.width >= parentWidth * 0.6 &&
    box.x <= stretchInset &&
    right <= stretchInset
  ) {
    return 'stretch';
  }

  if (Math.abs(box.x + box.width / 2 - parentWidth / 2) <= centerTolerance) {
    return 'center';
  }

  if (right < box.x && box.x + box.width / 2 > (parentWidth * 2) / 3) {
    return 'right';
  }

  return 'left';
}

/**
 * A node placed with its box at a point of its free parent, keeping its size.
 * Its horizontal pin follows where it lands unless the owner chose one, and
 * an element pinned to the center sits exactly on it. The box and parent size
 * are in logical pixels.
 */
export function positionAt(
  node: PageNode,
  box: LayerBox,
  parent: { width: number; height: number },
): PageNode {
  const horizontal = inferredHorizontalPin(
    node.position?.horizontal,
    box,
    parent.width,
  );
  const position = anchoredPosition(
    { horizontal, vertical: node.position?.vertical ?? 'top' },
    box,
    parent,
  );

  return {
    ...node,
    position:
      horizontal === 'center' && node.position?.horizontal !== 'center'
        ? { ...position, x: 0 }
        : position,
  };
}

export function freePlacementNodes(
  document: PageDocument,
  parentId: string,
  bounds: LayerBounds,
) {
  const parent = document.nodes.find((node) => node.id === parentId);
  const origin = bounds[parentId];

  if (parent?.type !== 'rectangle' || isFree(parent) || !origin) {
    return [];
  }

  const free: PageNode = {
    ...parent,
    layout: { ...parent.layout, direction: 'free' },
  };

  return [
    free,
    ...document.nodes
      .filter((node) => node.parentId === parentId)
      .map((node) => {
        const box = bounds[node.id];

        return box
          ? placeNode(node, free, {
              ...box,
              x: box.x - origin.x,
              y: box.y - origin.y,
            })
          : node;
      }),
  ];
}

export function measureLayers(surface: HTMLElement): LayerBounds {
  const root = surface.querySelector<HTMLElement>(
    '[aria-label="Page bounds"]',
  )!;
  const origin = root.getBoundingClientRect();
  const scale = origin.width / root.offsetWidth || 1;

  return Object.fromEntries(
    [...surface.querySelectorAll<HTMLElement>('[data-element-id]')].map(
      (element) => {
        // The page's content can sit in a narrower column, which is where
        // its children are placed.
        const box = (
          element === root
            ? (element.querySelector<HTMLElement>(
                `[data-node-children="${element.dataset.elementId}"]`,
              ) ?? element)
            : element
        ).getBoundingClientRect();

        return [
          element.dataset.elementId!,
          {
            x: (box.left - origin.left) / scale,
            y: (box.top - origin.top) / scale,
            width: box.width / scale,
            height: box.height / scale,
          },
        ];
      },
    ),
  );
}

export function groupLayers(
  document: PageDocument,
  ids: string[],
  bounds: LayerBounds,
) {
  const roots = selectionRoots(document, ids);

  const parentId = commonParent(document, roots);
  const origin = parentId ? bounds[parentId] : undefined;

  if (
    roots.length < 2 ||
    !parentId ||
    !origin ||
    roots.some((node) => !bounds[node.id])
  ) {
    return { document, ids };
  }

  const selected = new Set(roots.map((node) => node.id));
  const boxes = roots.map((node) => bounds[node.id]!);
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  const id = crypto.randomUUID();
  const group = placeNode(
    {
      id,
      parentId,
      type: 'rectangle',
      name: 'Group',
      isGroup: true,
      layout: emptyLayout,
      width: { mode: 'hug' },
      height: { mode: 'hug' },
      text: '',
      appearance: { fill: 'transparent' },
    },
    document.nodes.find((node) => node.id === parentId),
    {
      x: x - origin.x,
      y: y - origin.y,
      width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
      height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
    },
  );
  // The grouped elements keep the order they painted in, even when they
  // came from different parents.
  const grouped = roots.map((node) => {
    const box = bounds[node.id]!;

    return placeNode({ ...node, parentId: id }, group, {
      ...box,
      x: box.x - x,
      y: box.y - y,
    });
  });
  const nodes = document.nodes.filter((node) => !selected.has(node.id));

  return {
    document: { ...document, nodes: [...nodes, ...grouped, group] },
    ids: [id],
  };
}

/** The nearest rectangle that contains every node, so a group stays inside it. */
function commonParent(document: PageDocument, nodes: PageNode[]) {
  const ancestors = (node: PageNode) => {
    const ids: string[] = [];
    let parent = document.nodes.find((item) => item.id === node.parentId);

    while (parent) {
      ids.push(parent.id);
      parent = document.nodes.find((item) => item.id === parent!.parentId);
    }

    return ids;
  };

  const [first, ...rest] = nodes.map(ancestors);

  return first?.find((id) => rest.every((ids) => ids.includes(id)));
}

export function ungroupLayers(
  document: PageDocument,
  ids: string[],
  bounds: LayerBounds,
) {
  const groups = selectionRoots(document, ids).filter(
    (node) =>
      ids.includes(node.id) && node.type === 'rectangle' && node.isGroup,
  );
  const groupIds = new Set(groups.map((node) => node.id));
  const children: string[] = [];
  const nodes = document.nodes
    .filter((node) => !groupIds.has(node.id))
    .map((node) => {
      const parent = groups.find((group) => group.id === node.parentId);
      const box = bounds[node.id];
      const origin = parent?.parentId ? bounds[parent.parentId] : undefined;

      if (!parent || !box || !origin) {
        return node;
      }

      children.push(node.id);

      return placeNode(
        { ...node, parentId: parent.parentId },
        document.nodes.find((item) => item.id === parent.parentId),
        { ...box, x: box.x - origin.x, y: box.y - origin.y },
      );
    });

  return { document: { ...document, nodes }, ids: children };
}

export function reorderLayer(
  document: PageDocument,
  id: string,
  targetId: string,
  placement: 'before' | 'after' | 'inside',
  bounds: LayerBounds,
) {
  const node = document.nodes.find((item) => item.id === id);
  const target = document.nodes.find((item) => item.id === targetId);

  if (
    !node?.parentId ||
    !target ||
    node.id === target.id ||
    (placement === 'inside' && target.type !== 'rectangle')
  ) {
    return document;
  }

  const parentId = placement === 'inside' ? target.id : target.parentId;
  const destination = document.nodes.find((item) => item.id === parentId);

  // Combined shapes only take shapes.
  if (
    destination?.type === 'rectangle' &&
    destination.operation &&
    !isShape(node, document.nodes)
  ) {
    return document;
  }

  let ancestor = document.nodes.find((item) => item.id === parentId);

  while (ancestor) {
    if (ancestor.id === node.id) {
      return document;
    }

    ancestor = document.nodes.find((item) => item.id === ancestor!.parentId);
  }

  if (!parentId) {
    return document;
  }

  const box = bounds[id];
  const parent = bounds[parentId];
  const moved =
    box && parent && node.parentId !== parentId
      ? placeNode(
          { ...node, parentId },
          document.nodes.find((item) => item.id === parentId),
          { ...box, x: box.x - parent.x, y: box.y - parent.y },
        )
      : { ...node, parentId };
  const nodes = document.nodes.filter((item) => item.id !== id);
  const index = nodes.findIndex((item) => item.id === targetId);
  nodes.splice(index + (placement === 'before' ? 0 : 1), 0, moved);

  return { ...document, nodes };
}

/**
 * The document with a container's children reordered by where they sit:
 * top to bottom for a vertical stack and left to right for a horizontal one,
 * the other axis breaking ties. Other nodes keep their places.
 */
export function flowOrder(
  document: PageDocument,
  parentId: string,
  direction: 'vertical' | 'horizontal',
  bounds: LayerBounds,
): PageNode[] {
  const children = document.nodes.filter((node) => node.parentId === parentId);
  const [main, cross] =
    direction === 'vertical' ? (['y', 'x'] as const) : (['x', 'y'] as const);
  const sorted = children
    .map((node, index) => ({ node, index, box: bounds[node.id] }))
    .sort((a, b) =>
      a.box && b.box
        ? a.box[main] - b.box[main] || a.box[cross] - b.box[cross]
        : a.index - b.index,
    )
    .map((item) => item.node);
  let next = 0;

  return document.nodes.map((node) =>
    node.parentId === parentId ? sorted[next++]! : node,
  );
}

/**
 * Changes a rectangle's layout direction. Children of a free container that
 * becomes a stack flow, so they lose their positions; children of a stack
 * that becomes free keep where they were drawn, measured from the canvas.
 * Turning a stack the other way keeps its absolute children where they are
 * pinned.
 */
export function changeLayoutDirection(
  document: PageDocument,
  id: string,
  direction: PageLayout['direction'],
  bounds: LayerBounds,
): PageDocument {
  const node = document.nodes.find((item) => item.id === id);

  if (node?.type !== 'rectangle' || node.layout.direction === direction) {
    return document;
  }

  const placed =
    direction === 'free' ? freePlacementNodes(document, id, bounds) : [];
  const replacements = new Map(placed.map((item) => [item.id, item]));
  // Children of a free container stack in the order they sit on the page,
  // not the order they were drawn.
  const ordered =
    node.layout.direction === 'free' && direction !== 'free'
      ? flowOrder(document, id, direction, bounds)
      : document.nodes;

  return {
    ...document,
    nodes: ordered.map((item) => {
      if (item.id === id) {
        return { ...node, layout: { ...node.layout, direction } };
      }

      if (item.parentId !== id) {
        return item;
      }

      if (direction === 'free') {
        return replacements.get(item.id) ?? item;
      }

      return node.layout.direction === 'free' ? withoutPosition(item) : item;
    }),
  };
}

/**
 * Stretches a stack's flowing children across it, or stops. Stretching gives
 * every flowing child except circles Fill on the stack's cross axis, so its
 * size says what is drawn; circles keep their proportions. Stopping gives the
 * children that fill across the stack the size they have on the canvas.
 * Absolute children are left alone.
 */
export function stretchChildren(
  document: PageDocument,
  id: string,
  stretch: boolean,
  bounds: LayerBounds,
): PageDocument {
  const node = document.nodes.find((item) => item.id === id);

  if (node?.type !== 'rectangle' || node.layout.direction === 'free') {
    return document;
  }

  const cross = node.layout.direction === 'vertical' ? 'width' : 'height';

  return {
    ...document,
    nodes: document.nodes.map((item) => {
      if (item.id === id) {
        return {
          ...node,
          layout: { ...node.layout, align: stretch ? 'stretch' : 'start' },
        };
      }

      if (
        item.parentId !== id ||
        item.position ||
        item.type === 'circle' ||
        item.type === 'icon'
      ) {
        return item;
      }

      const { min, max } = item[cross];

      if (stretch) {
        return { ...item, [cross]: { mode: 'fill', min, max } };
      }

      const measured = bounds[item.id]?.[cross];

      return item[cross].mode === 'fill' && measured
        ? { ...item, [cross]: { mode: 'fixed', value: measured, min, max } }
        : item;
    }),
  };
}

/**
 * A length as the inspector shows it: at most two decimals, so values that
 * came from scaled canvas measurements stay readable.
 */
export function displayNumber(value: number) {
  return Math.round(value * 100) / 100;
}

/**
 * Moves nodes into a stack, before its flowing child at `index` or after the
 * last. The nodes keep their relative order and sizing modes and lose any
 * position, so they flow. Absolute children don't count towards the index.
 */
export function insertIntoStack(
  document: PageDocument,
  ids: string[],
  parentId: string,
  index: number,
): PageDocument {
  const parent = document.nodes.find((node) => node.id === parentId);
  const moving = new Set(ids);

  if (parent?.type !== 'rectangle' || isFree(parent)) {
    return document;
  }

  // A node can't move into itself or its own descendants.
  for (
    let ancestor: PageNode | undefined = parent;
    ancestor;
    ancestor = document.nodes.find((node) => node.id === ancestor!.parentId)
  ) {
    if (moving.has(ancestor.id)) {
      return document;
    }
  }

  const moved = document.nodes
    .filter((node) => moving.has(node.id) && node.parentId !== null)
    .map((node) => withoutPosition({ ...node, parentId }));

  if (!moved.length) {
    return document;
  }

  const nodes = document.nodes.filter((node) => !moving.has(node.id));
  const flowing = nodes.filter(
    (node) => node.parentId === parentId && !node.position,
  );
  const before = flowing[index];
  const lastChild = nodes.findLastIndex((node) => node.parentId === parentId);
  const at = before
    ? nodes.indexOf(before)
    : lastChild >= 0
      ? lastChild + 1
      : nodes.indexOf(parent) + 1;
  nodes.splice(at, 0, ...moved);

  return { ...document, nodes };
}

/**
 * A node placed in a free container: at the box, keeping its pins, with fill
 * sizes fixed at the box's size, since a free parent has no space to share.
 */
export function placeInFree(
  node: PageNode,
  box: LayerBox,
  parent: { width: number; height: number },
): PageNode {
  const fixed = (size: PageNode['width'], value: number) =>
    size.mode === 'fill'
      ? { mode: 'fixed' as const, value: Math.max(0.01, value) }
      : size;

  return positionAt(
    {
      ...node,
      width: fixed(node.width, box.width),
      height: fixed(node.height, box.height),
    },
    box,
    parent,
  );
}

/** The elements the canvas tools draw. The others are picked from a list. */
export type DrawnType = Exclude<
  PageNode['type'],
  'image' | 'icon' | 'component' | 'plugin'
>;

/** What the canvas does with the pointer: select, or draw an element. */
export type CanvasTool = 'select' | DrawnType;

/** A library image to place on a page, at its own size in pixels. */
export type PlacedImage = {
  assetId: string;
  name: string;
  width: number;
  height: number;
};

/** The widest and tallest a new image starts, keeping its proportions. */
const imageLimit = 480;

/**
 * The sizes a new element takes in a stack: it fits across the stack, takes
 * its drawn length along it, and text hugs its content. Circles, images
 * and icons keep their drawn size.
 */
function stackSizes(
  type: PageNode['type'],
  direction: 'vertical' | 'horizontal',
  box: LayerBox,
): Pick<PageNode, 'width' | 'height'> {
  const fixed = (value: number) => ({
    mode: 'fixed' as const,
    value: Math.max(0.01, value),
  });

  if (
    type === 'circle' ||
    type === 'image' ||
    type === 'icon' ||
    type === 'component'
  ) {
    return { width: fixed(box.width), height: fixed(box.height) };
  }

  // As tall as what it draws, which its plugin decides.
  if (type === 'plugin') {
    return { width: fixed(box.width), height: { mode: 'hug' } };
  }

  if (type === 'text') {
    return direction === 'vertical'
      ? { width: { mode: 'fill' }, height: { mode: 'hug' } }
      : { width: { mode: 'hug' }, height: { mode: 'hug' } };
  }

  return direction === 'vertical'
    ? { width: { mode: 'fill' }, height: fixed(box.height) }
    : { width: fixed(box.width), height: { mode: 'fill' } };
}

/**
 * Puts a new element in its parent at a box. In a stack it flows, sized for
 * the stack, before the flowing child at `index` or at the end.
 */
function insertElement(
  document: PageDocument,
  created: PageNode,
  box: LayerBox,
  index?: number,
) {
  const { id, parentId } = created;
  const parent = document.nodes.find((item) => item.id === parentId);

  if (parent?.type === 'rectangle' && !isFree(parent)) {
    const node: PageNode = {
      ...created,
      ...stackSizes(
        created.type,
        parent.layout.direction === 'horizontal' ? 'horizontal' : 'vertical',
        box,
      ),
    };
    const added = { ...document, nodes: [...document.nodes, node] };

    return {
      document:
        index === undefined || !parentId
          ? added
          : insertIntoStack(added, [id], parentId, index),
      id,
    };
  }

  const placed = placeNode(created, parent, box);
  // A parent of known width, such as the page's frame, pins the new element
  // where it lands, as moving it would. Its content may be a narrower column.
  const node =
    parent?.width.mode === 'fixed' && placed.position
      ? positionAt(
          placed,
          { ...box, x: placed.position.x, y: placed.position.y },
          {
            width: Math.min(
              parent.width.value,
              (parent.type === 'rectangle' && parent.layout.contentWidth) ||
                Infinity,
            ),
            height: 0,
          },
        )
      : placed;

  return { document: { ...document, nodes: [...document.nodes, node] }, id };
}

/**
 * Adds an element drawn at a box of its parent. In a stack it flows, sized
 * for the stack, before the flowing child at `index` or at the end.
 */
export function addElement(
  document: PageDocument,
  parentId: string,
  type: DrawnType,
  box: LayerBox,
  index?: number,
) {
  const id = crypto.randomUUID();
  const size = { mode: 'fixed' as const, value: 1 };
  const geometry = { id, parentId, width: size, height: size };
  const created: PageNode =
    type === 'rectangle'
      ? { ...geometry, type, layout: emptyLayout, text: '' }
      : type === 'circle'
        ? { ...geometry, type }
        : { ...geometry, type, text: 'New text', variant: 'paragraph' };

  return insertElement(document, created, box, index);
}

/**
 * The size a new image starts at: its own size, scaled down to fit the
 * starting limit and the width available, keeping its proportions.
 */
export function imageSize(
  image: Pick<PlacedImage, 'width' | 'height'>,
  available = Infinity,
) {
  const scale = Math.min(
    1,
    imageLimit / image.width,
    imageLimit / image.height,
    available / image.width,
  );

  return {
    width: Math.max(1, Math.round(image.width * scale)),
    height: Math.max(1, Math.round(image.height * scale)),
  };
}

/**
 * The width a parent's children have by its document alone: a fixed width,
 * within its content column, less its padding in pixels. Unknown for other
 * widths.
 */
function declaredContentWidth(parent: PageNode | undefined) {
  if (parent?.width.mode !== 'fixed') {
    return Infinity;
  }

  if (parent.type !== 'rectangle') {
    return parent.width.value;
  }

  const { padding, contentWidth } = parent.layout;
  const side = (value: (typeof padding)['left']) =>
    typeof value === 'number' ? value : 0;

  // The column caps the children's box, padding included.
  return (
    Math.min(parent.width.value, contentWidth || Infinity) -
    side(padding.left) -
    side(padding.right)
  );
}

/**
 * Adds a library image at a point of its parent, at its own proportions,
 * no wider than the parent's children can be: `available` when the canvas
 * measured it, else what the document says. Its name describes it until
 * the owner writes alt text.
 */
export function addImage(
  document: PageDocument,
  parentId: string,
  image: PlacedImage,
  point: { x: number; y: number },
  index?: number,
  available?: number,
) {
  const id = crypto.randomUUID();
  const parent = document.nodes.find((item) => item.id === parentId);
  const size = imageSize(image, available ?? declaredContentWidth(parent));
  const created: PageNode = {
    id,
    parentId,
    type: 'image',
    assetId: image.assetId,
    alt: image.name.slice(0, 500),
    fit: 'cover',
    width: { mode: 'fixed', value: size.width },
    height: { mode: 'fixed', value: size.height },
  };

  return insertElement(document, created, { ...point, ...size }, index);
}

/** How wide and tall a new icon starts. */
const iconSize = 48;

/** Places an icon at a point of its parent. In a stack it flows instead. */
export function addIcon(
  document: PageDocument,
  parentId: string,
  icon: IconRef,
  point: { x: number; y: number },
) {
  const size = { mode: 'fixed' as const, value: iconSize };
  const created: PageNode = {
    id: crypto.randomUUID(),
    parentId,
    type: 'icon',
    icon,
    label: '',
    width: size,
    height: size,
  };

  return insertElement(document, created, {
    ...point,
    width: iconSize,
    height: iconSize,
  });
}

/** Places something that a plugin draws. In a stack it flows instead. */
export function addPluginElement(
  document: PageDocument,
  parentId: string,
  { size, starts }: Pick<PageElement, 'size' | 'starts'>,
  point: { x: number; y: number },
) {
  const created: PageNode = {
    ...starts,
    id: crypto.randomUUID(),
    parentId,
    type: 'plugin',
    width: { mode: 'fixed', value: size.width },
    height: { mode: 'fixed', value: size.height },
  };

  return insertElement(document, created, { ...point, ...size });
}

/** Fields a new list's first item shows as words, at most two. */
function listedFields(collection: QueryCollection) {
  const words = collection.fields.filter((field) =>
    ['text', 'long-text', 'number', 'date', 'choice'].includes(field.type),
  );
  const title = words.find((field) => field.type === 'text') ?? words[0];

  return title
    ? [title, ...words.filter((field) => field !== title).slice(0, 1)]
    : [];
}

/**
 * Places a list of a collection's items at a point of its parent: a stack
 * that repeats its one item for each row of `variable`, the item showing
 * the collection's title and one more field to start with.
 */
export function addCollectionList(
  document: PageDocument,
  parentId: string,
  collection: QueryCollection,
  variable: string,
  point: { x: number; y: number },
  index?: number,
) {
  const width = 480;
  const stack = (gap: number, padding: number): PageLayout => ({
    ...emptyLayout,
    direction: 'vertical',
    gap,
    padding: { top: padding, right: padding, bottom: padding, left: padding },
    align: 'stretch',
  });
  const list: PageNode = {
    id: crypto.randomUUID(),
    parentId,
    type: 'rectangle',
    name: collection.name,
    text: '',
    layout: stack(16, 0),
    width: { mode: 'fixed', value: width },
    height: { mode: 'hug' },
    list: { variable },
  };
  const inserted = insertElement(
    document,
    list,
    { ...point, width, height: 120 },
    index,
  );
  // It grows with its rows, wherever it was placed.
  const placed = {
    ...inserted,
    document: {
      ...inserted.document,
      nodes: inserted.document.nodes.map((node) =>
        node.id === inserted.id
          ? { ...node, height: { mode: 'hug' as const } }
          : node,
      ),
    },
  };
  const item: PageNode = {
    id: crypto.randomUUID(),
    parentId: placed.id,
    type: 'rectangle',
    name: 'Item',
    text: '',
    layout: stack(8, 16),
    width: { mode: 'fill' },
    height: { mode: 'hug' },
  };
  const fields = listedFields(collection).map(
    (field, index): PageNode => ({
      id: crypto.randomUUID(),
      parentId: item.id,
      type: 'text',
      name: field.name,
      variant: index === 0 ? 'heading' : 'paragraph',
      text: field.name,
      width: { mode: 'fill' },
      height: { mode: 'hug' },
      links: { text: [{ variable, column: field.id }] },
    }),
  );

  return {
    ...placed,
    document: {
      ...placed.document,
      nodes: [...placed.document.nodes, item, ...fields],
    },
  };
}

/** The element each kind of field shows as in a list's item. */
export const listFieldKinds = {
  text: 'text',
  'long-text': 'text',
  formatted: 'text',
  number: 'text',
  date: 'text',
  choice: 'text',
  image: 'image',
  link: 'button',
} as const;

/** A new element that shows a field of each row of a list. */
function listFieldNode(
  kind: (typeof listFieldKinds)[keyof typeof listFieldKinds],
  parentId: string,
  field: CollectionField,
  link: { variable: string; column: string },
): PageNode {
  const base = { id: crypto.randomUUID(), parentId, name: field.name };

  if (kind === 'image') {
    return {
      ...base,
      type: 'image',
      alt: '',
      fit: 'cover',
      width: { mode: 'fill' },
      height: { mode: 'fixed', value: 200 },
      links: { image: link },
    };
  }

  if (kind === 'button') {
    return {
      ...base,
      type: 'rectangle',
      text: field.name,
      layout: {
        ...emptyLayout,
        direction: 'horizontal',
        padding: { top: 8, right: 16, bottom: 8, left: 16 },
      },
      width: { mode: 'hug' },
      height: { mode: 'hug' },
      appearance: { radius: 6, borderWidth: 1 },
      links: { action: link },
    };
  }

  return {
    ...base,
    type: 'text',
    variant: 'paragraph',
    text: field.name,
    width: { mode: 'fill' },
    height: { mode: 'hug' },
    links: { text: [link] },
  };
}

/**
 * The page with `field` shown at the end of a list's item, its first
 * container, or of the list when it has none: as text, an image or a
 * button that opens the field's link. Other fields add nothing.
 */
export function addListField(
  document: PageDocument,
  listId: string,
  field: CollectionField,
  variable: string,
): PageDocument {
  if (!(field.type in listFieldKinds)) {
    return document;
  }

  const kind = listFieldKinds[field.type as keyof typeof listFieldKinds];
  const item = document.nodes.find(
    (node) =>
      node.parentId === listId && node.type === 'rectangle' && !node.position,
  );
  const node = listFieldNode(kind, item?.id ?? listId, field, {
    variable,
    column: field.id,
  });

  return { ...document, nodes: [...document.nodes, node] };
}

/**
 * Places a copy of a component at a point of its parent, at its main
 * design's size. A design that grows with its content keeps growing.
 */
export function addCopy(
  document: PageDocument,
  parentId: string,
  component: Component,
  point: { x: number; y: number },
) {
  const root = component.design.nodes.find((node) => node.parentId === null);
  const width = root?.width.mode === 'fixed' ? root.width.value : 240;
  const height = root?.height.mode === 'fixed' ? root.height.value : 120;
  const created: PageNode = {
    id: crypto.randomUUID(),
    parentId,
    type: 'component',
    component: component.id,
    width: { mode: 'fixed', value: width },
    height: { mode: 'fixed', value: height },
  };
  const placed = insertElement(document, created, { ...point, width, height });

  if (root?.height.mode !== 'hug') {
    return placed;
  }

  return {
    ...placed,
    document: {
      ...placed.document,
      nodes: placed.document.nodes.map((node) =>
        node.id === placed.id
          ? { ...node, height: { mode: 'hug' as const } }
          : node,
      ),
    },
  };
}

/**
 * Moves a flowing child of a stack one place along the stack, when the stack
 * runs along `axis`. Anything else is left as it is, so the arrow keys across
 * a stack do nothing.
 */
export function moveInFlow(
  document: PageDocument,
  id: string,
  axis: 'vertical' | 'horizontal',
  step: -1 | 1,
): PageDocument {
  const node = document.nodes.find((item) => item.id === id);
  const parent = document.nodes.find((item) => item.id === node?.parentId);

  if (
    !node ||
    node.position ||
    parent?.type !== 'rectangle' ||
    parent.layout.direction !== axis
  ) {
    return document;
  }

  const flowing = document.nodes.filter(
    (item) => item.parentId === parent.id && !item.position,
  );
  const index = flowing.indexOf(node) + step;

  if (index < 0 || index >= flowing.length) {
    return document;
  }

  return insertIntoStack(document, [id], parent.id, index);
}
