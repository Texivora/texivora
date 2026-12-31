import {
  adapts,
  adaptTheme,
  applyStateOverrides,
  type BaseSizeClass,
  drawnLinkWords,
  type ElementDrawing,
  type IconDrawing,
  iconKey,
  nodeActions,
  nodeArticle,
  nodeText,
  type PageAction,
  type PageDocument,
  type PageNode,
  type PluginAction,
  type ProjectTheme,
  pluginActionKey,
  pluginElementKey,
  type ResolvedStates,
  readyPageDocument,
  resolveDocument,
  type SizeClass,
  sectionId,
  sizeClasses,
  sizeClassOrder,
  textPieces,
  treeOrder,
  widens,
  withElementImages,
} from '@texivora/kernel';
import { articleCss, articleHtml, headingAnchors } from './article';
import { declarations, type Style } from './css';
import { headerHeight } from './header';
import {
  type HoverScope,
  hasHover,
  hoverPaint,
  hoverQuery,
  hoverScope,
  hoverSelectors,
  hoverStyle,
  inheritsOnHover,
} from './hover';
import { optionClass, schemeButton, schemeCss } from './schemes';
import { shapePath } from './shapes';
import {
  childrenStyle,
  elementVariables,
  fillWindowChildrenStyle,
  fillWindowStyle,
  imageStyle,
  nodeStyle,
  shapePaint,
} from './style';

/** A page as it is in one size class, with the theme it is drawn with there. */
type SizeView = {
  size: SizeClass;
  document: PageDocument;
  theme: ProjectTheme | undefined;
};

const baseCss = [
  '*,*::before,*::after{box-sizing:border-box}',
  'body{margin:0;font-family:ui-sans-serif,system-ui,sans-serif;color:#0f172a;background:#f5f5f4}',
  '.page{margin:0 auto;background-color:#ffffff}',
  '.shape{background-color:#e2e8f0}',
  '.circle{border-radius:9999px}',
  // Images keep inside the element's rounded corners.
  '.image{overflow:hidden}',
  '.icon{display:block;width:100%;height:100%}',
  '.path{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}',
  // A linked combined shape takes clicks on its outline only.
  '.path a{pointer-events:visiblePainted;cursor:pointer}',
  '.text{margin:0;font:inherit;white-space:pre-wrap;overflow-wrap:break-word}',
  '.label{white-space:pre-wrap}',
  // Above the action of the element the words are in, which takes the rest.
  // A space where its words break would be underlined past the end of the line.
  '.link{position:relative;pointer-events:auto;color:inherit;text-decoration:underline;white-space:pre-line}',
  '.action{position:absolute;inset:0;display:block}',
  // Inside an action, only nested actions take clicks, so the deepest one wins.
  '.through{pointer-events:none}',
  '.target{pointer-events:auto}',
];

/** The rules of the elements that plugins draw, each once. */
function elementCss(
  drawings: readonly ElementDrawing[],
  theme: ProjectTheme | undefined,
) {
  return drawings.length === 0
    ? []
    : [
        `.plugin{display:grid;${declarations(elementVariables(theme))}}`,
        // The link comes first, and CSS can put a part above it.
        '.plugin>.action~*{pointer-events:none}',
        ...new Set(drawings.flatMap(({ styles }) => styles)),
      ];
}

/** The words of an element that a plugin draws, already escaped. */
function wordsOf({ html }: ElementDrawing = { html: '', styles: [] }) {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** A selector of one element and its declarations. */
type CssRule = [selector: string, declarations: string];

/** Rules for every width, and those of single size classes. */
type Sheet = { rules: CssRule[]; scoped: Map<SizeClass, CssRule[]> };

function emptySheet(): Sheet {
  return { rules: [], scoped: new Map() };
}

/**
 * Rules as CSS lines. `shared` writes the same declarations once for every
 * selector that has them; each element matches one rule of a kind, so their
 * order does not matter.
 */
function ruleLines(rules: CssRule[], shared: boolean) {
  if (!shared) {
    return rules.map(([selector, text]) => `${selector}{${text}}`).join('\n');
  }

  const selectors = new Map<string, string[]>();

  for (const [selector, text] of rules) {
    const known = selectors.get(text);

    if (known) {
      known.push(selector);
    } else {
      selectors.set(text, [selector]);
    }
  }

  return [...selectors]
    .map(([text, matching]) => `${matching.join(',')}{${text}}`)
    .join('\n');
}

/** A sheet as CSS lines, each size class's rules in their media query. */
function sheetLines({ rules, scoped }: Sheet, shared: boolean) {
  const queries = [...scoped].map(
    ([size, sizeRules]) =>
      `${sizeQuery(size)}{${ruleLines(sizeRules, shared)}}`,
  );

  return [ruleLines(rules, shared), ...queries].filter(Boolean);
}

/** The window widths of one size class, as a media query. */
function sizeQuery(size: SizeClass) {
  const { min, max } = sizeClasses[size];
  const bounds = [
    min > 0 ? `(min-width:${min}px)` : undefined,
    max === undefined ? undefined : `(max-width:${max - 0.02}px)`,
  ].filter(Boolean);

  return `@media ${bounds.join(' and ')}`;
}

/**
 * Whether a page changes anything for a size class other than its base, so
 * it lays out for the window's width instead of scaling its frame: it adapts
 * to other classes on its own, or has overrides for another class.
 */
export function adaptsToSize(document: PageDocument, base: BaseSizeClass) {
  return (
    adapts(document, 'compact', base) ||
    widens(document, 'expanded', base) ||
    document.nodes.some((node) =>
      Object.keys(node.overrides ?? {}).some((size) => size !== base),
    )
  );
}

/**
 * The outermost combined shape an element is part of. Its parts are not
 * published on their own, so links to them lead to the whole shape.
 */
function publishedTarget(document: PageDocument, nodeId: string) {
  let target = nodeId;
  let node = document.nodes.find((item) => item.id === nodeId);

  while (node?.parentId) {
    const parent = document.nodes.find((item) => item.id === node!.parentId);

    if (parent?.type === 'rectangle' && parent.operation) {
      target = parent.id;
    }

    node = parent;
  }

  return target;
}

/**
 * The anchor of each element: its section name, for the first element in
 * rendering order with that name, or a stable ID-based anchor for elements a
 * `scrollTo` action targets that have no section of their own. Parts of a
 * combined shape share the shape's anchor.
 */
export function sectionAnchors(document: PageDocument) {
  const anchors = new Map<string, string>();
  const taken = new Set<string>();

  for (const node of treeOrder(document.nodes)) {
    const section = node.name ? sectionId(node.name) : '';

    if (
      section &&
      !taken.has(section) &&
      publishedTarget(document, node.id) === node.id
    ) {
      taken.add(section);
      anchors.set(node.id, section);
    }
  }

  for (const action of document.nodes.flatMap(nodeActions)) {
    if (
      action.type !== 'scrollTo' ||
      anchors.has(action.nodeId) ||
      !document.nodes.some((item) => item.id === action.nodeId)
    ) {
      continue;
    }

    const target = publishedTarget(document, action.nodeId);

    if (!anchors.has(target)) {
      anchors.set(target, `node-${target}`);
    }

    anchors.set(action.nodeId, anchors.get(target)!);
  }

  return anchors;
}

/**
 * The address an action links to on the web, if it still has a target. An
 * action of a plugin has none, because it opens nothing.
 */
export function actionHref(
  action: PageAction,
  anchors: Map<string, string>,
  pageHref?: (pageId: string, item?: string) => string | undefined,
) {
  switch (action.type) {
    case 'navigate':
      return pageHref?.(action.pageId, action.item);
    case 'openUrl':
      return action.url;
    case 'email':
      return `mailto:${action.address}${action.subject ? `?subject=${encodeURIComponent(action.subject)}` : ''}`;
    case 'call':
      return `tel:${action.phone}`;

    case 'scrollTo': {
      const anchor = anchors.get(action.nodeId);

      return anchor ? `#${anchor}` : undefined;
    }

    case 'plugin':
      return undefined;
  }
}

/** The narrowest window a page is laid out for, in pixels. */
const narrowestPhone = 320;

/** A page in one size class with the overrides of the states it is in. */
function stated(
  document: PageDocument,
  states: ResolvedStates | undefined,
): PageDocument {
  if (!states) {
    return document;
  }

  return {
    ...document,
    nodes: document.nodes.map((node) =>
      node.stateOverrides ? applyStateOverrides(document, node, states) : node,
    ),
  };
}

/** The class an element's box takes its base look from, if it draws one. */
function boxClass(node: PageNode) {
  if (node.parentId === null) {
    return 'page';
  }

  const bare =
    ['text', 'image', 'icon', 'plugin'].includes(node.type) ||
    (node.type === 'rectangle' && node.operation !== undefined);

  return bare ? undefined : 'shape';
}

/**
 * Renders a page document to static markup and a stylesheet. Output is
 * deterministic for a given document, so a release can be rebuilt and
 * compared. Text is escaped and styles come only from validated appearance
 * values; no customer code is emitted.
 */
export function renderPage(
  saved: PageDocument,
  options: {
    pageHref?: (pageId: string, item?: string) => string | undefined;
    /**
     * Whether the page fills the browser window, as published sites do,
     * instead of keeping the width of the frame it was designed in. Anchored
     * elements then follow the window: centered ones stay centered and
     * right-anchored ones stay at the right edge.
     */
    fillWindow?: boolean;
    /** The project theme its token references resolve against. */
    theme?: ProjectTheme | undefined;
    /** The size class the page's own values are for. Desktop by default. */
    base?: BaseSizeClass | undefined;
    /**
     * Where a library image is served from. An image without one keeps its
     * box and shows nothing.
     */
    imageSrc?: (assetId: string) => string | undefined;
    /** What each icon draws, by its `iconKey`. One without shows nothing. */
    icons?: ReadonlyMap<string, IconDrawing> | undefined;
    /**
     * What each action of a plugin does, by its `pluginActionKey`. An element
     * whose action is missing here does nothing.
     */
    pluginActions?: ReadonlyMap<string, PluginAction> | undefined;
    /**
     * What each element of a plugin draws, by its `pluginElementKey`. One
     * without shows nothing.
     */
    elements?: ReadonlyMap<string, ElementDrawing> | undefined;
    /**
     * The state each element is in, for a page drawn with its data. Without
     * them every element shows its Ready design.
     */
    states?: ResolvedStates | undefined;
  } = {},
) {
  const { theme, states } = options;
  const base = options.base ?? 'expanded';
  const document = states ? saved : readyPageDocument(saved);
  const indexes = new Map(document.nodes.map((node, index) => [node, index]));
  const children = new Map<string, PageNode[]>();

  for (const node of document.nodes) {
    children.set(node.id, []);
  }

  for (const node of document.nodes) {
    children.get(node.parentId ?? '')?.push(node);
  }

  const look = emptySheet();
  // Under the pointer and under the keyboard, apart so a browser that does
  // not know one selector keeps the other's rules.
  const pointed = emptySheet();
  const focused = emptySheet();
  const anchors = sectionAnchors(document);
  const anchor = headingAnchors(new Set(anchors.values()));
  // Every size class when the page has overrides, so each rule can differ.
  const views: SizeView[] = (
    adaptsToSize(document, base) ? sizeClassOrder(base) : [base]
  ).map((size) => ({
    size,
    document: stated(resolveDocument(document, size, base, theme), states),
    theme:
      theme && adapts(document, size, base) ? adaptTheme(theme, size) : theme,
  }));

  /**
   * Adds one element's rule. When every size class gives the same style,
   * it applies at every width; otherwise each class gets its own rule for
   * its widths only, so no class has to undo another's declarations.
   */
  function rule(
    selector: string,
    index: number,
    styleOf: (view: SizeView, node: PageNode) => Style,
    sheet = look,
  ) {
    const texts = views.map((view) =>
      declarations(styleOf(view, view.document.nodes[index]!)),
    );

    if (texts.every((text) => text === texts[0])) {
      sheet.rules.push([selector, texts[0]!]);

      return;
    }

    views.forEach((view, at) => {
      const sized = sheet.scoped.get(view.size) ?? [];
      sized.push([selector, texts[at]!]);
      sheet.scoped.set(view.size, sized);
    });
  }

  /**
   * Adds the hover design of an element, if it has one in any size class, and
   * gives the scope of the elements inside it.
   */
  function hoverRules(
    index: number,
    opens: boolean,
    around: HoverScope<number>,
  ) {
    const nodes = views.map((view) => view.document.nodes[index]!);
    const hovers = nodes.some(hasHover);
    const { trigger, inside } = hoverScope(
      { id: index, opens, hovers, inherits: nodes.some(inheritsOnHover) },
      around,
    );

    if (!hovers) {
      return inside;
    }

    const { pointer, keyboard } = hoverSelectors(`.e${index}`, `.e${trigger}`);

    for (const [selector, sheet] of [
      [pointer, pointed],
      [keyboard, focused],
    ] as const) {
      rule(selector, index, (_, resolved) => hoverStyle(resolved), sheet);

      if (nodes.some((node) => node.type === 'rectangle' && node.operation)) {
        rule(
          `${selector} .p${index}`,
          index,
          (_, resolved) => hoverPaint(resolved),
          sheet,
        );
      }
    }

    return inside;
  }

  /** What an action of a plugin does, if the page knows it. */
  function pluginActionOf(action: PageAction | undefined) {
    return action?.type === 'plugin'
      ? options.pluginActions?.get(pluginActionKey(action))
      : undefined;
  }

  /** The first words an element shows. */
  function firstText(node: PageNode): string {
    if (node.type === 'text' && node.text.trim() && !node.hidden) {
      return node.text;
    }

    for (const child of children.get(node.id) ?? []) {
      const text = firstText(child);

      if (text) {
        return text;
      }
    }

    return '';
  }

  /** What an element of a plugin draws, if the page knows it. */
  function drawingOf(node: PageNode) {
    const drawing =
      node.type === 'plugin'
        ? options.elements?.get(pluginElementKey(node))
        : undefined;

    return (
      drawing && {
        ...drawing,
        html: withElementImages(drawing.html, (id) => options.imageSrc?.(id)),
      }
    );
  }

  /** An element's words, those that open something as links. */
  function words(node: Extract<PageNode, { type: 'text' | 'rectangle' }>) {
    const pieces = textPieces(node.links?.text) ?? [node.text];

    return pieces
      .map((piece) => {
        if (typeof piece === 'string') {
          return escapeHtml(piece);
        }

        const href = actionHref(piece.action, anchors, options.pageHref);
        const text = escapeHtml(drawnLinkWords(piece.words));
        const changes = pluginActionOf(piece.action);

        if (changes) {
          return `<button class="link" ${schemeButton(changes)}>${text}</button>`;
        }

        return href
          ? `<a class="link" href="${escapeHtml(href)}">${text}</a>`
          : text;
      })
      .join('');
  }

  function render(node: PageNode, around: HoverScope<number> = {}): string {
    const index = indexes.get(node)!;
    const isRoot = node.parentId === null;
    const link = node.action
      ? actionHref(node.action, anchors, options.pageHref)
      : undefined;
    const changes = pluginActionOf(node.action);
    const isPressed = Boolean(link || changes);
    const id = anchors.get(node.id);
    const combined = node.type === 'rectangle' && node.operation;
    const classes = [
      `e${index}`,
      boxClass(node),
      node.type === 'circle' ? 'circle' : undefined,
      node.type === 'image' ? 'image' : undefined,
      node.type === 'plugin' ? 'plugin' : undefined,
      around.linked !== undefined && isPressed ? 'target' : undefined,
      around.linked !== undefined && !isPressed ? 'through' : undefined,
    ].filter(Boolean);
    const parts: string[] = [];

    rule(`.e${index}`, index, (view, resolved) => {
      const style: Style = nodeStyle(view.document, resolved, {
        theme: view.theme,
      });

      if (isRoot && options.fillWindow) {
        Object.assign(
          style,
          fillWindowStyle(view.document, node, {
            // Leaves out what a phone's address bar covers.
            height: '100dvh',
            theme: view.theme,
          }),
        );
      }

      // Hidden elements take no space.
      return resolved.hidden ? { ...style, display: 'none' } : style;
    });

    const inside = hoverRules(index, isPressed, around);

    // Each item's link is named by the item, not by the card they share.
    const itemText =
      node.action?.type === 'navigate' && node.action.item && firstText(node);
    const drawing = drawingOf(node);
    const label = itemText || (node.name ?? nodeText(node));
    const labelHtml = label
      ? escapeHtml(label)
      : wordsOf(drawing) || 'Open link';

    if (changes) {
      parts.push(
        `<button class="action" ${schemeButton(changes)} aria-label="${escapeHtml(nodeText(node) || changes.label)}"></button>`,
      );
    }

    // A combined shape links from its outline instead, inside its SVG.
    if (link && !combined) {
      parts.push(
        `<a class="action" href="${escapeHtml(link)}" aria-label="${labelHtml}"></a>`,
      );
    }

    if (combined) {
      // Only the outline is published; the shapes it is made from are not.
      const size = (value: PageNode['width']) =>
        value.mode === 'fixed' ? value.value : 0;
      // The outline is drawn from the page's own geometry and stretches to
      // the shape's size in each size class.
      rule(`.p${index}`, index, (_, resolved) => shapePaint(resolved));
      const path = `<path class="p${index}" fill-rule="evenodd" d="${shapePath(document, node.id, theme)}"/>`;
      parts.push(
        `<svg class="path" viewBox="0 0 ${size(node.width)} ${size(node.height)}" preserveAspectRatio="none"${link ? '' : ' aria-hidden="true"'}>${link ? `<a href="${escapeHtml(link)}" aria-label="${labelHtml}">${path}</a>` : path}</svg>`,
      );
    } else if (node.type === 'rectangle') {
      rule(`.c${index}`, index, (view, resolved) => ({
        ...childrenStyle(resolved as typeof node, view.theme),
        ...(isRoot && options.fillWindow && fillWindowChildrenStyle(resolved)),
      }));

      const contents = (children.get(node.id) ?? [])
        .map((child) => render(child, inside))
        .join('');

      parts.push(
        `<div class="c${index}${isPressed ? ' through' : ''}"${node.layout.scroll ? ' tabindex="0"' : ''}>${node.text ? `<span class="label">${words(node)}</span>` : ''}${contents}</div>`,
      );
    } else if (node.type === 'text') {
      const article = nodeArticle(node);
      const tag = node.variant === 'heading' ? 'h2' : 'p';

      parts.push(
        article === undefined
          ? `<${tag} class="text">${words(node)}</${tag}>`
          : `<div class="article">${articleHtml(article, { anchor })}</div>`,
      );
    } else if (node.type === 'image') {
      // A linked image without data shows nothing.
      const src = node.assetId && options.imageSrc?.(node.assetId);

      if (src) {
        rule(`.i${index}`, index, (_, resolved) =>
          resolved.type === 'image' ? imageStyle(resolved.fit) : {},
        );
        parts.push(
          `<img class="i${index}" src="${escapeHtml(src)}" alt="${escapeHtml(node.alt)}" loading="lazy" decoding="async">`,
        );
      }
    } else if (node.type === 'icon') {
      const own = options.icons?.get(iconKey(node.icon));
      // A link says what the icon means already.
      const described =
        node.label && !isPressed
          ? `role="img" aria-label="${escapeHtml(node.label)}"`
          : 'aria-hidden="true"';
      // The icon of what is chosen takes the place of its own.
      const icons = changes?.options.some(({ icon }) => icon)
        ? changes.options.map((option) => ({
            drawing: option.icon ?? own,
            name: `icon ${optionClass(changes, option.value)}`,
          }))
        : [{ drawing: own, name: 'icon' }];

      for (const { drawing, name } of icons) {
        // Its markup was checked when the plugin was installed.
        if (drawing) {
          parts.push(
            `<svg class="${name}" viewBox="0 0 ${drawing.width} ${drawing.height}" ${described}>${drawing.body}</svg>`,
          );
        }
      }
    } else if (drawing) {
      parts.push(drawing.html);
    }

    return `<div class="${classes.join(' ')}"${id ? ` id="${escapeHtml(id)}"` : ''}>${parts.join('')}</div>`;
  }

  const root = document.nodes.find((node) => node.parentId === null)!;
  const html = render(root);

  if (
    options.fillWindow &&
    views.some((view) => view.document.nodes.some((node) => node.sticky))
  ) {
    // Links to a section stop below the header that stays above it.
    rule('html', indexes.get(root)!, (view) => ({
      scrollPaddingTop:
        headerHeight(
          view.document,
          sizeClasses[view.size].min || narrowestPhone,
          view.theme,
        ) || undefined,
    }));
  }

  // The rows of a list mostly look the same, so they share their rules.
  const shared = states !== undefined;
  const pointedLines = sheetLines(pointed, shared);

  return {
    html,
    css: [
      ...baseCss,
      ...(document.nodes.some((node) => nodeArticle(node) !== undefined)
        ? articleCss
        : []),
      ...(options.pluginActions?.size ? schemeCss : []),
      ...elementCss(
        document.nodes.flatMap((node) => drawingOf(node) ?? []),
        theme,
      ),
      ...sheetLines(look, shared),
      ...(pointedLines.length > 0
        ? [`${hoverQuery}{${pointedLines.join('\n')}}`]
        : []),
      ...sheetLines(focused, shared),
    ].join('\n'),
  };
}
