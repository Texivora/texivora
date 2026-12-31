import { z } from 'zod';
import { iconRef } from './icons';
import {
  nodeId,
  outsideAddress,
  type PageAction,
  pageAction,
  webUrl,
} from './page-actions';
import { pageAppearance } from './page-appearance';
import {
  isValueLink,
  linkedVariables,
  type PropLink,
  propId,
  propLink,
  textTemplate,
  type ValueLink,
  valueLink,
  type WordLink,
} from './page-links';
import {
  type PageLength,
  type PositionedPageDocument,
  type PositionedPageNode,
  positionedPageDocument,
} from './positioned-pages';
import { sectionId } from './sections';
import { stateCondition } from './state-condition';
import { tokenRef } from './tokens';
import { variableId } from './variables';

export { outsideAddress, type PageAction, pageAction };

const sizeLimit = z.number().finite().min(0).max(100000);
const sizeLimits = { min: sizeLimit.optional(), max: sizeLimit.optional() };

/** How an element's width or height is decided, in logical pixels. */
export const pageSize = z.discriminatedUnion('mode', [
  z
    .object({
      mode: z.literal('fixed'),
      value: z.number().finite().gt(0, 'Enter a positive size.').max(100000),
      ...sizeLimits,
    })
    .strict(),
  z.object({ mode: z.literal('fill'), ...sizeLimits }).strict(),
  z.object({ mode: z.literal('hug'), ...sizeLimits }).strict(),
  z
    .object({
      mode: z.literal('relative'),
      percent: z.number().finite().gt(0, 'Enter a positive size.').max(1000),
      ...sizeLimits,
    })
    .strict(),
]);

const offset = z.number().finite().min(-100000).max(100000);

/**
 * Places an element against its parent instead of in its parent's flow. The
 * anchors match Figma constraints. `stretch` insets the near side by the
 * offset and the far side by `right` or `bottom`, or by the offset too when
 * that is missing, as older pages store it.
 */
export const pagePosition = z
  .object({
    mode: z.literal('absolute'),
    x: offset,
    y: offset,
    horizontal: z.enum(['left', 'right', 'center', 'stretch']),
    vertical: z.enum(['top', 'bottom', 'center', 'stretch']),
    right: offset.optional(),
    bottom: offset.optional(),
  })
  .strict();

/**
 * Keeps an element of a stack in view while what holds it scrolls past, `top`
 * pixels from the top of the window or of the frame that scrolls. It keeps its
 * place in the stack. False lets it scroll away where a wider class or the
 * base design keeps it in view.
 */
export const pageSticky = z.union([
  z.object({ top: z.number().finite().min(0).max(10000) }).strict(),
  z.literal(false),
]);

const spacing = z.number().finite().min(0).max(10000);
// A gap or padding side: pixels, or a spacing token from the theme.
const themeSpacing = z.union([spacing, tokenRef]);

/** How a rectangle arranges its children: a flexbox subset, or free placement. */
export const pageLayout = z
  .object({
    direction: z.enum(['vertical', 'horizontal', 'free']),
    gap: themeSpacing,
    padding: z
      .object({
        top: themeSpacing,
        right: themeSpacing,
        bottom: themeSpacing,
        left: themeSpacing,
      })
      .strict(),
    align: z.enum(['start', 'center', 'end', 'stretch']),
    justify: z.enum(['start', 'center', 'end', 'space-between']),
    wrap: z.boolean(),
    /**
     * The widest the content may be, in pixels: wider containers center it
     * in a column of this width, while their own fill and border span the
     * whole width. 0 or left out, the content spans the whole width.
     */
    contentWidth: z.number().int().min(0).max(10000).optional(),
    /**
     * A row with columns is a grid: its children take equal columns, as
     * many to a line as this says, and continue on the next line. Left out,
     * a row keeps its children on one line, sized as they are.
     */
    columns: z.number().int().min(1).max(12).optional(),
    /**
     * Keeps a row's children on one line. With columns, `columns` of them fit
     * the width and the rest go past its edge. One that scrolls stays a line
     * on small screens, where other rows stack.
     */
    oneLine: z.boolean().optional(),
    /**
     * A column with rows starts another beside it after this many children,
     * each as wide as its widest child. Left out, a column is one line.
     */
    rows: z.number().int().min(1).max(100).optional(),
    scroll: z.boolean().optional(),
    /** Hides what does not fit, unless it scrolls. */
    clip: z.boolean().optional(),
  })
  .strict();

/**
 * How a combined shape joins its shapes, bottom shape first: union keeps the
 * area any covers, subtract cuts every shape above from the bottom one,
 * intersect keeps the area all cover and exclude keeps the area an odd number
 * cover.
 */
export const shapeOperation = z.enum([
  'union',
  'subtract',
  'intersect',
  'exclude',
]);

/**
 * How an image fills its box: cover crops it to fill the box, contain shows
 * all of it inside the box and fill stretches it to the box.
 */
export const imageFit = z.enum(['cover', 'contain', 'fill']);

/** Clockwise turn in degrees around the element's center. */
const rotation = z.number().min(-360).max(360);

/** A layout change for one size class: any field, and any padding side. */
const layoutOverride = pageLayout
  .omit({ padding: true })
  .partial()
  .extend({
    padding: pageLayout.shape.padding.partial().optional(),
    /** 0 makes a grid from a wider class a row again. */
    columns: z.number().int().min(0).max(12).optional(),
  })
  .strict();

/**
 * What one size class changes about an element. It never changes what the
 * element is: its type, parent, order, text and action stay the same.
 */
export const nodeOverride = z
  .object({
    width: pageSize.optional(),
    height: pageSize.optional(),
    position: pagePosition.optional(),
    sticky: pageSticky.optional(),
    rotation: rotation.optional(),
    hidden: z.boolean().optional(),
    layout: layoutOverride.optional(),
    appearance: pageAppearance.optional(),
  })
  .strict();

/**
 * What a state changes about an element: a size class's fields, and `flow`,
 * which lets an element placed freely in the base design flow in a stack.
 */
export const stateOverride = nodeOverride
  .extend({ flow: z.literal(true).optional() })
  .strict();

export const stateId = nodeId;
export const builtinState = z.enum(['loading', 'error', 'notFound', 'empty']);
export const elementState = z.discriminatedUnion('kind', [
  z
    .object({
      id: stateId,
      kind: builtinState,
      name: z.string().trim().min(1).max(60),
    })
    .strict(),
  z
    .object({
      id: stateId,
      kind: z.literal('custom'),
      name: z.string().trim().min(1).max(60),
      condition: stateCondition,
    })
    .strict(),
]);

/** The icons a loading indicator can show. */
export const loaderIcon = z.enum([
  'spinner',
  'loader',
  'refresh',
  'hourglass',
  'clock',
  'dots',
  'sparkles',
]);

/**
 * What an element shows while its data loads and it has no Loading design:
 * a skeleton of itself, or an icon centered in its box.
 */
export const elementLoader = z.discriminatedUnion('type', [
  z.object({ type: z.literal('skeleton') }).strict(),
  z.object({ type: z.literal('indicator'), icon: loaderIcon }).strict(),
]);

/** A component prop's ID, which bindings and copies name it by. */
export { propId };

/** An image in the project's library. */
const libraryImage = z.strictObject({
  type: z.literal('asset'),
  assetId: z.uuid(),
});

/**
 * A link prop's value: an address, or an image in the project's library.
 * An image draws a library image, and an action opens an address.
 */
export const linkValue = z.discriminatedUnion('type', [
  z.object({ type: z.literal('url'), url: webUrl }).strict(),
  libraryImage,
]);

/** A value a copy gives one of its component's props. */
export const propValue = z.union([
  z.string().max(2000),
  z.boolean(),
  linkValue,
]);

/**
 * Where an element of a component's main design takes values from the
 * component's props: its image or where it goes, and whether it
 * shows. Elements of pages have none.
 */
export const propBindings = z
  .object({
    link: propId.optional(),
    visible: propId.optional(),
  })
  .strict();

/**
 * A copy filled from a variable: which column gives each prop its value, and
 * for a list, the stack that holds one copy for each of its rows. Without
 * `list`, the first row fills a single copy. A prop left out keeps the
 * copy's own value.
 */
export const componentFill = z
  .object({
    variable: variableId,
    props: z.record(propId, valueLink.omit({ variable: true })),
    list: z
      .object({
        direction: z.enum(['vertical', 'horizontal']),
        gap: themeSpacing,
        /** Going across: false keeps one line; left out, copies wrap. */
        wrap: z.boolean().optional(),
        /**
         * Going across: how many copies share the width equally. The rest go
         * on the next line, or past the edge when they do not wrap.
         */
        columns: pageLayout.shape.columns,
        /** Going down: how many copies a column holds before the next. */
        rows: pageLayout.shape.rows,
        /** The most copies shown, whatever the data has. */
        limit: z.number().int().min(1).max(1000).optional(),
        scroll: z.boolean().optional(),
        clip: z.boolean().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

const base = {
  id: nodeId,
  parentId: nodeId.nullable(),
  name: z.string().trim().min(1).max(100).optional(),
  appearance: pageAppearance.optional(),
  action: pageAction.optional(),
  width: pageSize,
  height: pageSize,
  position: pagePosition.optional(),
  sticky: pageSticky.optional(),
  rotation: rotation.optional(),
  /** Hidden elements take no space. */
  hidden: z.boolean().optional(),
  states: z.array(elementState).max(16).optional(),
  /** Left out, the nearest enclosing element's choice, then a skeleton. */
  loader: elementLoader.optional(),
  stateOverrides: z.record(stateId, stateOverride).optional(),
  /** In a component's main design, the props this element shows. */
  bind: propBindings.optional(),
  showIn: z
    .object({ owner: nodeId, states: z.array(stateId).min(1).max(17) })
    .strict()
    .optional(),
  /**
   * Changes for the size classes other than the app's base. Each class
   * starts from the one nearer the base.
   */
  overrides: z
    .object({
      compact: nodeOverride.optional(),
      medium: nodeOverride.optional(),
      expanded: nodeOverride.optional(),
    })
    .strict()
    .optional(),
};

const settingName = z.string().min(1).max(60);
/** The most characters of a text that a plugin gets. */
export const maximumElementText = 2000;
/** What people can set of something that a plugin brings. */
const plainValue = z.union([
  z.string().max(maximumElementText),
  z.number(),
  z.boolean(),
]);

/** A value of an element that a plugin draws. */
export const elementValue = z.union([plainValue, libraryImage]);

const plainInput = z.strictObject({ value: elementValue });

/**
 * A value that a plugin gives, such as one that depends on others. The page
 * keeps which plugin it is and what it needs, and never what it gave.
 */
export type ValueSource = {
  source: { plugin: string; author: string; key: string };
  /** The values that it looks at, by a name that only the plugin knows. */
  inputs: Readonly<Record<string, SourceInput>>;
  /** What someone chose for it, which only the plugin can read. */
  settings?: z.infer<ReturnType<typeof z.json>> | undefined;
};
export type SourceInput =
  | z.infer<typeof plainInput>
  | ValueLink
  | PropLink
  | ValueSource;

/** How deep a value can depend on others that plugins give. */
const maximumSourceDepth = 4;

function sourceSchema(depth: number): z.ZodType<ValueSource, ValueSource> {
  const input = z.union([
    plainInput,
    valueLink,
    propLink,
    ...(depth < maximumSourceDepth ? [sourceSchema(depth + 1)] : []),
  ]);

  return z.strictObject({
    source: z.strictObject({
      plugin: settingName,
      author: settingName,
      key: settingName,
    }),
    inputs: z
      .record(settingName, input)
      .refine((inputs) => Object.keys(inputs).length <= 60, {
        error: 'Use up to 60 values.',
      }),
    settings: z
      .json()
      .refine((settings) => JSON.stringify(settings).length <= 20000, {
        error: 'These settings are too long.',
      })
      .optional(),
  });
}

export const valueSource = sourceSchema(1);

/** What gives a value of an element that a plugin draws. */
const elementData = z.union([valueLink, propLink, valueSource]);
export type ElementData = z.infer<typeof elementData>;
export type ElementValue = z.infer<typeof elementValue>;

export const pageNode = z.discriminatedUnion('type', [
  z
    .object({
      ...base,
      type: z.literal('rectangle'),
      layout: pageLayout,
      text: z.string().max(2000),
      isGroup: z.boolean().optional(),
      /** Makes a group a combined shape: one outline from its shapes. */
      operation: shapeOperation.optional(),
      /**
       * Text of its own words and values, shown instead of `text`, and a
       * link field's value that it opens when pressed, over `action`.
       */
      links: z
        .object({ text: textTemplate.optional(), action: valueLink.optional() })
        .strict()
        .optional(),
      /**
       * Shows its contents once for each row of a variable, such as the
       * items of a collection. Values inside read their own row.
       */
      list: z.object({ variable: variableId }).strict().optional(),
    })
    .strict(),
  z.object({ ...base, type: z.literal('circle') }).strict(),
  z
    .object({
      ...base,
      type: z.literal('text'),
      text: z.string().max(2000),
      variant: z.enum(['heading', 'paragraph']),
      /** Text of its own words and values, shown instead of `text`. */
      links: z.object({ text: textTemplate.optional() }).strict().optional(),
    })
    .strict(),
  z
    .object({
      ...base,
      type: z.literal('image'),
      /**
       * An image in the project's asset library. An image linked to an
       * image field, or bound to a prop, may leave it out and show nothing
       * until its data or copy does.
       */
      assetId: z.uuid().optional(),
      /** Describes the image for people who cannot see it; empty if decorative. */
      alt: z.string().trim().max(500),
      fit: imageFit,
      /** An image field's value, and a value for its description. */
      links: z
        .object({ image: valueLink.optional(), alt: valueLink.optional() })
        .strict()
        .optional(),
    })
    .strict(),
  z
    .object({
      ...base,
      /** An icon of a pack installed in the project, in its text color. */
      type: z.literal('icon'),
      icon: iconRef,
      /** Describes the icon for people who cannot see it; empty if decorative. */
      label: z.string().trim().max(200),
    })
    .strict(),
  z
    .object({
      ...base,
      /**
       * A copy of a component: the component's main design with this
       * copy's prop values, at this copy's size and place.
       */
      type: z.literal('component'),
      component: z.uuid(),
      /** Values for the component's props, by ID; left out, the default. */
      props: z.record(propId, propValue).optional(),
      /** Data that gives props their values, over the copy's own. */
      fill: componentFill.optional(),
    })
    .strict(),
  z
    .object({
      ...base,
      /**
       * Something that a plugin draws. The page keeps where it is from and
       * what it was given, and never the HTML that comes of it. The plugin
       * checks both when the page is saved.
       */
      type: z.literal('plugin'),
      plugin: z.strictObject({ name: settingName, author: settingName }),
      props: z.record(settingName, elementValue).optional(),
      /**
       * Values that come from data, or in a component from its props. They
       * go over the ones in `props`, unless there is nothing to read.
       */
      data: z.record(settingName, elementData).optional(),
      /** CSS of its own for its parts, by their name. */
      css: z.record(settingName, z.string().max(5000)).optional(),
    })
    .strict(),
]);

/** The most elements a page or a main design holds. */
export const maximumPageNodes = 100;

/** Plain values only, which their plugins check when a page is saved. */
export const pageSettings = z
  .record(settingName, z.record(settingName, plainValue))
  .refine((settings) => JSON.stringify(settings).length <= 20_000, {
    message: 'The settings of this page are too long.',
  });
export type PageSettings = z.infer<typeof pageSettings>;

/** The page document version Studio saves and releases record. */
export const pageDocumentVersion = 28;

/**
 * A version 28 page document, as Studio saves it. Version 5 added theme
 * token references, version 6 size-class overrides and hidden elements,
 * version 7 the switch that turns off adapting to other classes, version 8 a
 * container's content width, version 9 images, version 10 links to
 * variables, version 11 element states, version 12 loaders, version 13
 * component copies and prop bindings, version 14 fills, which replace
 * containers that repeated for a list, version 15 lists shown from a
 * collection and version 16 grids, images that come only from their
 * data and buttons that open a link field. Version 17 adds scrolling frames and version 18 props
 * inside texts, which replace binding a whole text to one, and images that
 * come only from a prop. Version 19 adds
 * pages made for each item of a collection. Version 20 adds how a list's
 * copies share lines, how many show and hiding what overflows. Version 21
 * adds elements that stay in view, version 22 icons, version 23 links on
 * words of a text, version 24 hover designs, version 25 what plugins keep
 * about the page, version 26 fonts that plugins add, version 27 elements that
 * plugins draw and version 28 images and data in those. Version 4 to 27 pages read
 * unchanged apart from version 13's lists and those bindings.
 */
export const currentPageDocument = z
  .object({
    version: z.literal(pageDocumentVersion),
    nodes: z.array(pageNode).min(1).max(maximumPageNodes),
    role: z.enum(['page', 'notFound', 'error']).optional(),
    /**
     * The collection this page is made for each item of. Sites serve it
     * once per live item, at the item's own address.
     */
    itemsOf: z.uuid().optional(),
    /**
     * Whether the page adapts to other size classes on its own. Left out,
     * it does; false shows its own values and overrides only.
     */
    adapt: z.boolean().optional(),
    /** What plugins keep about the page, by the name of each. */
    settings: pageSettings.optional(),
  })
  .strict()
  .superRefine((document, context) => {
    const nodes = new Map(document.nodes.map((node) => [node.id, node]));
    const roots = document.nodes.filter((node) => node.parentId === null);
    const states = new Map<string, string>();

    for (const node of document.nodes) {
      const kinds = new Set<string>();

      for (const state of node.states ?? []) {
        if (
          state.id === 'ready' ||
          states.has(state.id) ||
          (state.kind !== 'custom' && kinds.has(state.kind))
        ) {
          context.addIssue({
            code: 'custom',
            message:
              'Use unique state IDs and one design for each built-in state.',
          });
        }

        states.set(state.id, node.id);
        kinds.add(state.kind);
      }

      if (
        node.type === 'image' &&
        !node.assetId &&
        !node.links?.image &&
        !node.bind?.link
      ) {
        context.addIssue({
          code: 'custom',
          message: 'Choose an image, or link the element to an image field.',
        });
      }
    }

    if (
      nodes.size !== document.nodes.length ||
      roots.length !== 1 ||
      roots[0]?.type !== 'rectangle' ||
      roots[0].position ||
      roots[0].sticky ||
      roots[0].hidden
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Use unique elements and one page rectangle.',
      });
    }

    for (const node of document.nodes) {
      const owners = new Set([node.id]);
      let parent = nodes.get(node.parentId ?? '');

      while (parent && !owners.has(parent.id)) {
        owners.add(parent.id);
        parent = nodes.get(parent.parentId ?? '');
      }

      for (const id of Object.keys(node.stateOverrides ?? {})) {
        if (!owners.has(states.get(id) ?? '')) {
          context.addIssue({
            code: 'custom',
            message:
              'State overrides and visibility must name a state on this element or one of its parents.',
          });
        }
      }

      for (const override of Object.values(node.stateOverrides ?? {})) {
        const issue = overrideIssue(node, override);

        if (issue) {
          context.addIssue({ code: 'custom', message: issue });
        }

        if (override.flow && override.position) {
          context.addIssue({
            code: 'custom',
            message: 'An element either flows or is placed in a state.',
          });
        }
      }

      if (
        node.showIn &&
        (!owners.has(node.showIn.owner) ||
          node.showIn.states.some(
            (id) => id !== 'ready' && states.get(id) !== node.showIn?.owner,
          ))
      ) {
        context.addIssue({
          code: 'custom',
          message: 'Show in must use states of an enclosing element.',
        });
      }

      if (node.parentId === null && node.showIn) {
        context.addIssue({
          code: 'custom',
          message: 'The page must stay visible in every state.',
        });
      }

      for (const override of Object.values(node.overrides ?? {})) {
        const issue = override && overrideIssue(node, override);

        if (issue) {
          context.addIssue({ code: 'custom', message: issue });
        }
      }
    }

    for (const node of document.nodes) {
      if (node.type === 'rectangle' && node.operation) {
        const children = document.nodes.filter(
          (child) => child.parentId === node.id,
        );

        if (
          node.parentId === null ||
          !node.isGroup ||
          node.layout.direction !== 'free' ||
          node.width.mode !== 'fixed' ||
          node.height.mode !== 'fixed' ||
          children.length === 0 ||
          !children.every((child) => isShape(child, document.nodes))
        ) {
          context.addIssue({
            code: 'custom',
            message:
              'Combined shapes hold only rectangles, circles and other combined shapes.',
          });
        }
      }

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

    // Settings have a limit of their own, so they take no room from the design.
    const { settings: _, ...design } = document;

    if (new TextEncoder().encode(JSON.stringify(design)).byteLength > 131072) {
      context.addIssue({
        code: 'custom',
        message: 'Keep this page under 128 KiB.',
      });
    }
  });

/**
 * What is wrong with a size class's override of a node, if anything. The page
 * stays one visible rectangle in every class, and combined shapes keep the
 * fixed size and free layout their outline needs.
 */
function overrideIssue(node: PageNode, override: z.infer<typeof nodeOverride>) {
  if (override.layout && node.type !== 'rectangle') {
    return 'Only rectangles have a layout.';
  }

  if (
    node.parentId === null &&
    (override.position || override.sticky || override.hidden)
  ) {
    return 'The page cannot be placed or hidden.';
  }

  if (
    node.type === 'rectangle' &&
    node.operation &&
    ((override.width && override.width.mode !== 'fixed') ||
      (override.height && override.height.mode !== 'fixed') ||
      (override.layout?.direction && override.layout.direction !== 'free'))
  ) {
    return 'Combined shapes keep a fixed size and free placement.';
  }

  return undefined;
}

/**
 * Whether a node can be part of a combined shape: a circle, a rectangle
 * without children, or another combined shape.
 */
export function isShape(
  node: PageNode,
  nodes: readonly { parentId: string | null }[],
) {
  if (node.type === 'circle') {
    return true;
  }

  return (
    node.type === 'rectangle' &&
    (node.operation !== undefined ||
      (!node.isGroup && !nodes.some((child) => child.parentId === node.id)))
  );
}

export type PageDocument = z.output<typeof currentPageDocument>;
export type PageNode = z.infer<typeof pageNode>;
export type PageSize = z.infer<typeof pageSize>;
export type PagePosition = z.infer<typeof pagePosition>;
export type PageLayout = z.infer<typeof pageLayout>;
export type ShapeOperation = z.infer<typeof shapeOperation>;
export type ImageFit = z.infer<typeof imageFit>;
export type ImageNode = Extract<PageNode, { type: 'image' }>;
export type IconNode = Extract<PageNode, { type: 'icon' }>;
export type CopyNode = Extract<PageNode, { type: 'component' }>;
export type LinkValue = z.infer<typeof linkValue>;
export type PropValue = z.infer<typeof propValue>;
export type PropBindings = z.infer<typeof propBindings>;
export type ComponentFill = z.infer<typeof componentFill>;
export type ElementState = z.infer<typeof elementState>;
export type StateOverride = z.infer<typeof stateOverride>;
export type BuiltinState = z.infer<typeof builtinState>;
export type ElementLoader = z.infer<typeof elementLoader>;
export type LoaderIcon = z.infer<typeof loaderIcon>;

/** A prop in a drawn text: its value, if it has one, and what tests it. */
export type FilledProp = {
  prop: string;
  name: string;
  value?: string | ValueLink;
  sample?: string;
};

export type FilledPart = string | ValueLink | WordLink | FilledProp;

/**
 * What filling a copy adds to the elements it is drawn as. It is worked out
 * when copies are drawn, never stored.
 */
export type FilledValues = {
  /** On the copy's box: the data it shows, and whether and how far it repeats. */
  from?: { variable: string; list: boolean; limit?: number };
  /** Where the element goes when clicked. */
  action?: ValueLink;
  /** Whether the element shows. */
  visible?: ValueLink;
  /**
   * A text with props as its copy draws it, piece by piece, so an editor can
   * still tell a prop from the words around it.
   */
  text?: FilledPart[];
  /** Set when the copy's own value hides it, until `visible` is read. */
  hidden?: true;
};

/** What a filled copy gives a drawn element; undefined for stored ones. */
export function filledValues(node: PageNode) {
  return (node as PageNode & { filled?: FilledValues }).filled;
}

export function isValueSource(
  from: ElementData | SourceInput,
): from is ValueSource {
  return 'source' in from;
}

/** Every field and prop that something reads, also those inside others. */
export function sourceLinks(
  from: ElementData | SourceInput,
): (ValueLink | PropLink)[] {
  if (isValueSource(from)) {
    return Object.values(from.inputs).flatMap(sourceLinks);
  }

  return 'value' in from ? [] : [from];
}

/** The values set in Studio that a plugin can give. */
function plainInputs(
  from: ElementData | SourceInput,
): z.infer<typeof elementValue>[] {
  if (isValueSource(from)) {
    return Object.values(from.inputs).flatMap(plainInputs);
  }

  return 'value' in from ? [from.value] : [];
}

/** What gives the values of an element of a plugin, by their name. */
export function elementSources(node: PageNode) {
  return node.type === 'plugin' ? Object.entries(node.data ?? {}) : [];
}

/** The values from data that an element of a plugin shows or looks at. */
export function elementLinks(node: PageNode) {
  return elementSources(node).flatMap(([, from]) =>
    sourceLinks(from).filter(isValueLink),
  );
}

/** The variables an element shows data from, each once. */
export function nodeVariables(node: PageNode) {
  const filled = filledValues(node);
  const links = 'links' in node ? node.links : undefined;
  const others = [
    node.type === 'component' ? node.fill : undefined,
    node.type === 'rectangle' ? node.list : undefined,
    filled?.from,
    filled?.action,
    filled?.visible,
  ];

  return [
    ...new Set([
      ...linkedVariables(links ?? {}),
      ...others.flatMap((item) => (item ? [item.variable] : [])),
      ...elementLinks(node).map(({ variable }) => variable),
    ]),
  ];
}

/** The list a copy shows one of itself for each row of, if any. */
export function repeatedVariable(node: PageNode) {
  if (node.type === 'component') {
    return node.fill?.list && node.fill.variable;
  }

  if (node.type === 'rectangle' && node.list) {
    return node.list.variable;
  }

  const from = filledValues(node)?.from;

  return from?.list ? from.variable : undefined;
}

/** How many of a list's `count` rows it shows: all, unless it has a limit. */
export function shownRows(node: PageNode, count: number) {
  const limit =
    node.type === 'component'
      ? node.fill?.list?.limit
      : filledValues(node)?.from?.limit;

  return Math.min(count, limit ?? count);
}

/**
 * How far from the top an element stays in view, or undefined when it scrolls
 * away. Only an element that flows in a stack can stay in view.
 */
export function stickyTop(node: PageNode, parent: PageNode | undefined) {
  return node.sticky &&
    !node.position &&
    parent?.type === 'rectangle' &&
    parent.layout.direction !== 'free'
    ? node.sticky.top
    : undefined;
}

/**
 * Whether a list keeps its shape on small screens: one that scrolls along a
 * line, or through columns, instead of stacking its copies.
 */
export function scrollsSideways(node: PageNode | undefined) {
  if (node?.type !== 'rectangle' || !node.layout.scroll) {
    return false;
  }

  // A published list's copies no longer say what they repeat, so its layout
  // has to be enough.
  const { direction, wrap, columns, oneLine, rows } = node.layout;

  return direction === 'horizontal'
    ? oneLine === true ||
        (!wrap && columns === undefined && repeatedVariable(node) !== undefined)
    : direction === 'vertical' && rows !== undefined;
}

/** The library images a page shows, each once. */
export function pageAssetIds(document: Pick<PageDocument, 'nodes'>) {
  return [
    ...new Set(
      document.nodes.flatMap((node) => {
        if (node.type === 'image') {
          return node.assetId ? [node.assetId] : [];
        }

        // So do the values of copies and of what plugins draw.
        const values =
          node.type === 'component' || node.type === 'plugin'
            ? Object.values(node.props ?? {})
            : [];

        return [
          ...values,
          ...elementSources(node).flatMap(([, from]) => plainInputs(from)),
        ].flatMap((value) =>
          typeof value === 'object' && value.type === 'asset'
            ? [value.assetId]
            : [],
        );
      }),
    ),
  ];
}

/** What an element says: its own words, or those that describe what it draws. */
export function nodeText(node: PageNode) {
  switch (node.type) {
    case 'text':
    case 'rectangle':
      return node.text;
    case 'image':
      return node.alt;
    case 'icon':
      return node.label;
    default:
      return '';
  }
}

/** The icons a page shows. One it shows twice is listed twice. */
export function pageIcons(document: Pick<PageDocument, 'nodes'>) {
  return document.nodes.flatMap((node) =>
    node.type === 'icon' ? [node.icon] : [],
  );
}

/**
 * Something a conversion could not keep exactly. Viewport lengths become
 * pixels at the 1200 by 800 design board, percentage spacing resolves against
 * the element's width, and links that no longer fit an action are dropped.
 * Containers no longer repeat for a list, so each shows its contents once.
 */
export type PageConversionNote = {
  nodeId: string;
  kind: 'viewportLength' | 'relativeSpacing' | 'droppedLink' | 'droppedList';
};

const board = { width: 1200, height: 800 };

/** An element a section link can name. */
type LinkTarget = {
  id: string;
  parentId: string | null;
  name?: string | undefined;
};

/**
 * The action a link means, as typed into Studio or stored by version 3:
 * http(s), mailto and tel URLs, or `#name` for the first layer with that
 * section name. Returns undefined for anything else.
 */
export function linkAction(
  link: string,
  nodes: readonly LinkTarget[],
): PageAction | undefined {
  const value = link.trim();

  if (value.startsWith('#')) {
    const section = sectionId(value.slice(1));
    const target = section
      ? treeOrder(nodes).find(
          (node) => node.name && sectionId(node.name) === section,
        )
      : undefined;

    return target ? { type: 'scrollTo', nodeId: target.id } : undefined;
  }

  let url: URL;

  try {
    url = new URL(value);
  } catch {
    return undefined;
  }

  const action =
    url.protocol === 'mailto:'
      ? {
          type: 'email' as const,
          address: safeDecode(url.pathname),
          subject: url.searchParams.get('subject') ?? undefined,
        }
      : url.protocol === 'tel:'
        ? { type: 'call' as const, phone: safeDecode(url.pathname) }
        : { type: 'openUrl' as const, url: value };
  const parsed = pageAction.safeParse(action);

  return parsed.success ? parsed.data : undefined;
}

/** The link Studio shows for an action that a link can express. */
export function actionLink(action: PageAction, document: PageDocument) {
  switch (action.type) {
    case 'openUrl':
      return action.url;
    case 'email':
      return `mailto:${action.address}${action.subject ? `?subject=${encodeURIComponent(action.subject)}` : ''}`;
    case 'call':
      return `tel:${action.phone}`;

    case 'scrollTo': {
      const name = document.nodes.find(
        (node) => node.id === action.nodeId,
      )?.name;

      return name ? `#${sectionId(name)}` : '';
    }

    default:
      return '';
  }
}

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Nodes in rendering order: each parent before its children, depth first. */
export function treeOrder<
  TNode extends { id: string; parentId: string | null },
>(nodes: readonly TNode[]) {
  const ordered: TNode[] = [];

  const visit = (parentId: string | null) => {
    for (const node of nodes) {
      if (node.parentId === parentId) {
        ordered.push(node);
        visit(node.id);
      }
    }
  };

  visit(null);

  return ordered;
}

/**
 * Converts a version 1 to 3 document to version 5 so it renders as before:
 * free rectangles become free containers with absolutely placed children,
 * stacks keep their direction and spacing, and lengths become logical pixels.
 */
export function convertPositionedPage(document: PositionedPageDocument) {
  const notes: PageConversionNote[] = [];
  const byId = new Map(document.nodes.map((node) => [node.id, node]));

  function fontSize(node: PositionedPageNode | undefined): number {
    if (!node) {
      return 16;
    }

    return (
      node.appearance?.fontSize ??
      (node.type === 'text' && node.variant === 'heading'
        ? 32
        : fontSize(node.parentId ? byId.get(node.parentId) : undefined))
    );
  }

  function pixels(
    length: PageLength,
    node: PositionedPageNode,
    viewport: number,
  ) {
    if (length.unit === 'vw' || length.unit === 'vh') {
      notes.push({ nodeId: node.id, kind: 'viewportLength' });
    }

    const value =
      length.value *
      (length.unit === 'rem'
        ? 16
        : length.unit === 'em'
          ? fontSize(node)
          : length.unit === 'vw'
            ? board.width / 100
            : length.unit === 'vh'
              ? board.height / 100
              : length.unit === '%'
                ? viewport / 100
                : 1);

    return Math.min(100000, value);
  }

  function size(
    length: PageLength,
    node: PositionedPageNode,
    axis: 'width' | 'height',
  ): PageSize {
    if (length.unit === '%' && node.parentId !== null) {
      return { mode: 'relative', percent: Math.min(1000, length.value) };
    }

    return {
      mode: 'fixed',
      value: Math.max(0.01, pixels(length, node, board[axis])),
    };
  }

  function spacing(length: PageLength, node: PositionedPageNode) {
    if (length.unit === '%') {
      notes.push({ nodeId: node.id, kind: 'relativeSpacing' });
    }

    const width = size(node.width, node, 'width');

    return Math.min(
      10000,
      pixels(length, node, width.mode === 'fixed' ? width.value : board.width),
    );
  }

  function action(node: PositionedPageNode): PageAction | undefined {
    if (!node.action) {
      return undefined;
    }

    if (node.action.type === 'page') {
      return { type: 'navigate', pageId: node.action.pageId };
    }

    const converted = linkAction(node.action.url, document.nodes);

    if (!converted) {
      notes.push({ nodeId: node.id, kind: 'droppedLink' });
    }

    return converted;
  }

  const nodes = document.nodes.map((node): PageNode => {
    const parent = node.parentId ? byId.get(node.parentId) : undefined;
    const width = size(node.width, node, 'width');
    const height = size(node.height, node, 'height');
    const intent = action(node);
    const converted = {
      id: node.id,
      parentId: node.parentId,
      ...(node.name === undefined ? {} : { name: node.name }),
      ...(node.appearance === undefined ? {} : { appearance: node.appearance }),
      ...(intent === undefined ? {} : { action: intent }),
      width,
      height:
        node.parentId === null &&
        node.type === 'rectangle' &&
        node.sizing === 'content'
          ? {
              mode: 'hug' as const,
              min: height.mode === 'fixed' ? height.value : 0,
            }
          : height,
      ...(parent?.type === 'rectangle' && parent.layout === 'free'
        ? {
            position: {
              mode: 'absolute' as const,
              x: node.x,
              y: node.y,
              horizontal: 'left' as const,
              vertical: 'top' as const,
            },
          }
        : {}),
    };

    if (node.type === 'rectangle') {
      const padding = spacing(node.padding, node);

      return {
        ...converted,
        type: 'rectangle',
        layout: {
          direction: node.layout,
          gap: spacing(node.gap, node),
          padding: {
            top: padding,
            right: padding,
            bottom: padding,
            left: padding,
          },
          align: 'start',
          justify: 'start',
          wrap: false,
        },
        text: node.text,
        ...(node.isGroup === undefined ? {} : { isGroup: node.isGroup }),
      };
    }

    return node.type === 'circle'
      ? { ...converted, type: 'circle' }
      : {
          ...converted,
          type: 'text',
          text: node.text,
          variant: node.variant,
        };
  });

  return {
    document: { version: pageDocumentVersion, nodes },
    notes: notes.filter(
      (note, index) =>
        notes.findIndex(
          (other) => other.nodeId === note.nodeId && other.kind === note.kind,
        ) === index,
    ),
  };
}

/** An older page's element as far as its list link needs reading. */
const listedNode = z.looseObject({
  id: z.string(),
  links: z.looseObject({ list: z.unknown() }),
});

/** The elements of an older page that repeated their contents for a list. */
function listNotes(nodes: readonly unknown[]): PageConversionNote[] {
  return nodes.flatMap((node) => {
    const listed = listedNode.safeParse(node);

    return listed.success && listed.data.links.list !== undefined
      ? [{ nodeId: listed.data.id, kind: 'droppedList' as const }]
      : [];
  });
}

/** An older page's element without the list its contents repeated for. */
function withoutList(node: unknown) {
  const listed = listedNode.safeParse(node);

  if (!listed.success) {
    return node;
  }

  const { links, ...rest } = listed.data;
  const { list: _, ...kept } = links;

  return Object.keys(kept).length > 0 ? { ...rest, links: kept } : rest;
}

const boundNode = z.looseObject({
  links: z.looseObject({}).optional(),
  bind: z.looseObject({ text: z.string() }),
});

/** An older design's element whose whole text showed a prop, as a template. */
function withPropText(node: unknown) {
  const bound = boundNode.safeParse(node);

  if (!bound.success) {
    return node;
  }

  const { bind, links, ...rest } = bound.data;
  const { text, ...kept } = bind;

  return {
    ...rest,
    links: { ...links, text: [{ prop: text }] },
    ...(Object.keys(kept).length > 0 && { bind: kept }),
  };
}

// Versions 4 to 26 lack only newer optional fields and element types, so
// apart from version 13's lists and texts bound to props, they need only
// their version raised.
const earlierPageDocument = z
  .looseObject({
    version: z.union([
      z.literal(4),
      z.literal(5),
      z.literal(6),
      z.literal(7),
      z.literal(8),
      z.literal(9),
      z.literal(10),
      z.literal(11),
      z.literal(12),
      z.literal(13),
      z.literal(14),
      z.literal(15),
      z.literal(16),
      z.literal(17),
      z.literal(18),
      z.literal(19),
      z.literal(20),
      z.literal(21),
      z.literal(22),
      z.literal(23),
      z.literal(24),
      z.literal(25),
      z.literal(26),
      z.literal(27),
    ]),
    nodes: z.array(z.unknown()),
  })
  .transform((document) => ({
    ...document,
    version: pageDocumentVersion,
    nodes: document.nodes.map((node) => withPropText(withoutList(node))),
  }))
  .pipe(currentPageDocument);

/** Reads any stored page version as the current one. */
export const pageDocument = z.union([
  currentPageDocument,
  earlierPageDocument,
  positionedPageDocument
    .transform((document) => convertPositionedPage(document).document)
    .pipe(currentPageDocument),
]);

/**
 * Reads a stored page with the notes from converting it, so Studio can tell
 * the owner what an older page lost.
 */
export function readPageDocument(value: unknown) {
  const current = currentPageDocument.safeParse(value);

  if (current.success) {
    return { success: true as const, document: current.data, notes: [] };
  }

  const earlier = earlierPageDocument.safeParse(value);

  if (earlier.success) {
    return {
      success: true as const,
      document: earlier.data,
      notes: listNotes((value as { nodes: unknown[] }).nodes),
    };
  }

  const positioned = positionedPageDocument.safeParse(value);

  if (!positioned.success) {
    return { success: false as const, error: current.error };
  }

  const converted = convertPositionedPage(positioned.data);
  const document = currentPageDocument.safeParse(converted.document);

  return document.success
    ? {
        success: true as const,
        document: document.data,
        notes: converted.notes,
      }
    : { success: false as const, error: document.error };
}

export const pageName = z
  .string()
  .trim()
  .min(1, 'Enter a page name.')
  .max(100, 'Use 100 characters or fewer.');

/** Places an element at a point of its free parent with a fixed size. */
export function placedGeometry(box: {
  x: number;
  y: number;
  width: number;
  height: number;
}) {
  return {
    position: {
      mode: 'absolute' as const,
      x: Math.max(-100000, Math.min(100000, box.x)),
      y: Math.max(-100000, Math.min(100000, box.y)),
      horizontal: 'left' as const,
      vertical: 'top' as const,
    },
    width: { mode: 'fixed' as const, value: Math.max(0.01, box.width) },
    height: { mode: 'fixed' as const, value: Math.max(0.01, box.height) },
  };
}

function offsetLimit(value: number) {
  return Math.round(Math.max(-100000, Math.min(100000, value)) * 100) / 100;
}

/**
 * The position that puts an element's box at a point of its parent while
 * keeping its anchors, so moving an element never changes how it follows its
 * parent's size. The box and parent size are in logical pixels.
 */
export function anchoredPosition(
  anchors: Pick<PagePosition, 'horizontal' | 'vertical'>,
  box: { x: number; y: number; width: number; height: number },
  parent: { width: number; height: number },
): PagePosition {
  function offset(
    anchor: PagePosition['horizontal'] | PagePosition['vertical'],
    start: number,
    size: number,
    available: number,
  ) {
    if (anchor === 'right' || anchor === 'bottom') {
      return available - start - size;
    }

    if (anchor === 'center') {
      return start + size / 2 - available / 2;
    }

    return start;
  }

  return {
    mode: 'absolute',
    x: offsetLimit(offset(anchors.horizontal, box.x, box.width, parent.width)),
    y: offsetLimit(offset(anchors.vertical, box.y, box.height, parent.height)),
    horizontal: anchors.horizontal,
    vertical: anchors.vertical,
    // Stretched elements keep both insets, so pinning keeps their size.
    ...(anchors.horizontal === 'stretch' && {
      right: offsetLimit(parent.width - box.x - box.width),
    }),
    ...(anchors.vertical === 'stretch' && {
      bottom: offsetLimit(parent.height - box.y - box.height),
    }),
  };
}

export const emptyLayout: PageLayout = {
  direction: 'free',
  gap: 0,
  padding: { top: 0, right: 0, bottom: 0, left: 0 },
  align: 'start',
  justify: 'start',
  wrap: false,
};

/**
 * The device frames a page is designed in, in logical pixels. A frame is only
 * where a design starts: published pages fill the window, and elements follow
 * it through their anchors. Pages cannot have custom frame sizes.
 */
export const pageFrames = {
  desktop: { width: 1440, height: 1024 },
  laptop: { width: 1280, height: 832 },
  tablet: { width: 834, height: 1194 },
  phone: { width: 393, height: 852 },
} as const;

export type PageFrame = keyof typeof pageFrames;

/** The frame a page is designed in, or undefined for an older custom width. */
export function pageFrame(document: PageDocument): PageFrame | undefined {
  const root = document.nodes.find((node) => node.parentId === null)!;

  return (Object.keys(pageFrames) as PageFrame[]).find(
    (frame) =>
      root.width.mode === 'fixed' &&
      root.width.value === pageFrames[frame].width,
  );
}

/**
 * The page designed in another frame: the page takes the frame's width and
 * grows with its content from the frame's height.
 */
export function withPageFrame(
  document: PageDocument,
  frame: PageFrame,
): PageDocument {
  const { width, height } = pageFrames[frame];

  return {
    ...document,
    nodes: document.nodes.map((node) =>
      node.parentId === null
        ? {
            ...node,
            width: { mode: 'fixed', value: width },
            height: { mode: 'hug', min: height },
          }
        : node,
    ),
  };
}

/** How a new page lays out its content: a vertical stack, full width. */
const newPageLayout: PageLayout = {
  ...emptyLayout,
  direction: 'vertical',
  align: 'stretch',
};

/**
 * A new, empty page in the Desktop frame. Its content stacks vertically and
 * stretches across the page; converted older pages keep free placement.
 */
export function createPageDocument(): PageDocument {
  return currentPageDocument.parse({
    version: pageDocumentVersion,
    nodes: [
      {
        id: 'root',
        parentId: null,
        type: 'rectangle',
        width: { mode: 'fixed', value: pageFrames.desktop.width },
        height: { mode: 'hug', min: pageFrames.desktop.height },
        layout: newPageLayout,
        text: '',
      },
    ],
  });
}

export function supportsPages(type: string) {
  return type === 'application' || type === 'static-site';
}
