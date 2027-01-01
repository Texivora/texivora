import {
  type CopyNode,
  filledValues,
  isPropLink,
  isValueLink,
  isValueSource,
  isWordLink,
  type LoaderIcon,
  nodeArticle,
  nodeLoader,
  nodeTemplate,
  nodeText,
  nodeVariables,
  type PageAction,
  type PageDocument,
  type PageNode,
  repeatedVariable,
  stickyTop,
  textPieces,
} from '@texivora/kernel';
import {
  childrenStyle,
  fillWindowChildrenStyle,
  fillWindowStyle,
  type HoverScope,
  hasHover,
  hoveredNode,
  hoverPaint,
  hoverScope,
  inheritsOnHover,
  nodeStyle,
  shapePaint,
  shapePath,
} from '@texivora/page-renderer';
import { cn } from '@texivora/ui/lib/utils';
import { Database, Pin } from 'lucide-react';
import {
  type CSSProperties,
  type MouseEvent,
  use,
  useId,
  useMemo,
} from 'react';
import { useComponents } from '../../../-hooks/components';
import { exampleNode } from '../../../-utils/component-props';
import type { CanvasTool } from '../../../-utils/layers';
import { clickTarget } from '../../../-utils/shapes';
import { Article } from '../../article';
import { CopyDesignContext } from '../components/copy-design';
import { useComponentDesign } from '../components/design';
import { showsHover, useHoverDesign } from '../hover-design';
import { ActionLink } from './action-link';
import { useExpandedPage } from './copies';
import {
  CanvasLoading,
  CanvasRow,
  useCanvasEditing,
  useElementState,
  useInLoading,
  useInsideList,
  useListRows,
  usePlaceholders,
  useShownNode,
} from './data';
import { useElementDrag } from './drag';
import type { CanvasDraft } from './gestures';
import { ResizeHandles } from './handles';
import { HoverBorder } from './hover-border';
import { HoverRules } from './hover-rules';
import { CanvasIcon } from './icon';
import { CanvasImage } from './image';
import { LinkedWords } from './linked-words';
import { loaderIcons } from './loader-icons';
import { CanvasPluginElement } from './plugin-element';
import { RotateHandle } from './rotate-handle';
import { CanvasScaleContext } from './scale';
import { SpacingOverlay } from './spacing-overlay';
import { TextEditor } from './text-editor';
import { TextPieces } from './text-pieces';
import { useCanvasTheme } from './theme';
import { useTokenViews } from './token-view';
import { PreviewWindowContext } from './window';

type CanvasElementProps = {
  node: PageNode;
  model: PageDocument;
  selectedId: string;
  preview: boolean;
  interactive?: boolean;
  tool: CanvasTool;
  draft: CanvasDraft | null;
  scope: string;
  onChange?: ((node: PageNode) => void) | undefined;
  onSelect: (id: string, additive?: boolean) => void;
  selectedIds: string[];
  onSelection?: ((ids: string[]) => void) | undefined;
  onChangeDocument?:
    | ((document: PageDocument, focusId: string) => void)
    | undefined;
  onFollow?: ((pageId: string) => void) | undefined;
  /** The text element being edited in place, if any. */
  editingId?: string | null;
  /** Whether the words of the text being edited can't change. */
  keepsWords?: boolean | undefined;
  onEditDone?: ((node: PageNode, next: PageNode) => void) | undefined;
  /**
   * Draws inside a copy, or one of a list's later rows: outside selection,
   * and left out of the elements the canvas measures and drops onto.
   */
  copy?: boolean;
  /** What the elements around it decide about its hover design in Preview. */
  around?: HoverScope<string>;
};

export function CanvasElement(props: CanvasElementProps) {
  if (props.node.type === 'component') {
    return <CanvasCopy {...props} node={props.node} />;
  }

  return <CanvasShape {...props} />;
}

/**
 * A copy of a component: its main design with the copy's prop values, at
 * the copy's size and place. Double-clicking it selects the element under
 * the pointer, which opens the copy's contents for editing.
 */
function CanvasCopy(props: CanvasElementProps & { node: CopyNode }) {
  const { document: components } = useComponents();
  const drafts = use(CopyDesignContext)?.drafts;
  const saved = components.components.find(
    (item) => item.id === props.node.component,
  );
  const component = (saved && drafts?.[saved.id]?.current) ?? saved;
  // Every copy in the page drawn as its design, copies inside designs too.
  const expanded = useExpandedPage(props.model);
  const box =
    expanded.nodes.find((node) => node.id === props.node.id) ?? props.node;

  /** The topmost element of the design under the pointer. */
  function elementAt(event: MouseEvent<HTMLElement>) {
    const own = new Set(
      component?.design.nodes.map((node) => `${props.node.id}-${node.id}`),
    );

    return [
      ...event.currentTarget.querySelectorAll<HTMLElement>(
        '[data-prop-target]',
      ),
    ].findLast((element) => {
      const bounds = element.getBoundingClientRect();

      return (
        own.has(element.dataset.propTarget!) &&
        event.clientX >= bounds.left &&
        event.clientX <= bounds.right &&
        event.clientY >= bounds.top &&
        event.clientY <= bounds.bottom
      );
    })?.dataset.propTarget;
  }

  return (
    <CanvasShape
      {...props}
      elementAt={elementAt}
      model={expanded}
      node={box}
      interaction={{ node: props.node, model: props.model }}
      sealed
      missing={!saved}
    />
  );
}

function CanvasShape({
  sealed = false,
  missing = false,
  elementAt,
  interaction,
  ...props
}: CanvasElementProps & {
  /** A copy's box: its contents are drawn but not chosen or dropped into. */
  sealed?: boolean;
  /** A copy of a component the project no longer has. */
  missing?: boolean;
  /** What double-clicking a copy selects inside it. */
  elementAt?: (event: MouseEvent<HTMLElement>) => string | undefined;
  /** Editing always uses the stored copy, never its expanded design. */
  interaction?: { node: PageNode; model: PageDocument };
}) {
  const { node, model, selectedId, preview, tool, draft, onSelect } = props;
  const { theme } = useCanvasTheme();
  const design = useComponentDesign();
  // The element as the state it is in draws it.
  const { node: stated, state } = useElementState(node);
  const shown = useShownNode(
    design
      ? exampleNode(stated, {
          document: model,
          props: design.props,
          example: design.example,
        })
      : stated,
  );
  // Undesigned loading draws the element and its contents as a skeleton,
  // or hides them behind the loading indicator it or a parent chose.
  const loading = state?.kind === 'loading' && !state.designed;
  const loader = loading ? nodeLoader(model, node) : undefined;
  const indicator = loader?.type === 'indicator' ? loader.icon : undefined;
  const skeleton = useInLoading() || loading;
  const empty = state?.kind === 'empty' && !state.designed;
  const text =
    shown.type === 'rectangle' || shown.type === 'text' ? shown.text : '';
  const list = repeatedVariable(node);
  // A fallback design shows once without a row's values, even when
  // previewing it with development items.
  const fallback =
    list !== undefined &&
    (state?.kind === 'empty' ||
      (state?.designed &&
        (state.kind === 'loading' || state.kind === 'error')));
  const rows = useListRows(fallback ? undefined : list, node);
  const copy = props.copy === true;
  const { sourceRef, targetRef, dragging, over, line } = useElementDrag({
    ...props,
    ...interaction,
    enabled:
      !preview &&
      tool === 'select' &&
      !draft &&
      props.editingId !== node.id &&
      clickTarget(model, node.id, props.selectedIds) === node.id,
  });
  const isRoot = node.parentId === null;
  const scale = use(CanvasScaleContext);
  const previewed = use(PreviewWindowContext);
  const fills = isRoot && previewed;
  const insideList = useInsideList();
  const dynamic =
    !preview &&
    !copy &&
    !isRoot &&
    nodeVariables(interaction?.node ?? node).length > 0 &&
    (interaction?.node.type === 'component' || list || !insideList);
  const children = model.nodes.filter((item) => item.parentId === node.id);
  const following = preview && props.interactive !== false;
  const box = draft?.id === node.id && !draft.creating ? draft.box : null;
  const combined = node.type === 'rectangle' && node.operation !== undefined;
  const parent = model.nodes.find((item) => item.id === node.parentId);
  // Shapes inside a combined shape only lend it their outline.
  const part = parent?.type === 'rectangle' && parent.operation !== undefined;
  // Until one of them is chosen, they draw no outline and take no clicks, so
  // only the combined outline is there to select.
  const entered =
    part && clickTarget(model, node.id, props.selectedIds) === node.id;
  const outline = useMemo(
    () => (combined && !part ? shapePath(model, node.id, theme) : ''),
    [combined, part, model, node.id, theme],
  );
  const { hovered } = useHoverDesign();
  // A hover design is being edited, so this is drawn as the pointer on that
  // element would show it.
  const hovering = !preview && showsHover(model, node.id, hovered);
  const paint = hovering ? hoverPaint(node) : shapePaint(node);
  const selected =
    !preview &&
    (props.selectedIds.includes(node.id) ||
      (props.selectedIds.length === 0 && selectedId === node.id));
  const placeholders = usePlaceholders();
  const editing = useCanvasEditing();
  const { viewOf } = useTokenViews();
  // Chosen on its own, a text shows its linked values as chips to set up. A
  // copy's come from its fill, which is set in its action bar, and so do
  // those of the texts inside it.
  const chips =
    !sealed &&
    selected &&
    !copy &&
    !skeleton &&
    props.selectedIds.length === 1 &&
    props.onChange !== undefined &&
    (node.type === 'text' || node.type === 'rectangle') &&
    node.links?.text !== undefined;
  const template = nodeTemplate(node);
  // Inside copies, props come with the copy's values.
  const drawn =
    filledValues(shown)?.text ??
    template?.map((part) =>
      isPropLink(part) ? { prop: part.prop, name: 'Missing prop' } : part,
    );
  const hasProps = drawn?.some(
    (part) => typeof part === 'object' && 'prop' in part,
  );
  const named = drawn?.some(
    (part) =>
      typeof part === 'object' && !isWordLink(part) && viewOf(part) === 'name',
  );
  // A text whose one value is an image shows it, until its name is asked for.
  const pictured =
    node.type === 'text' && shown.type === 'image' && !named
      ? shown
      : undefined;
  // So does a formatted value, whose settings are in the action bar.
  const article = named ? undefined : nodeArticle(shown);
  const base = pictured ?? stated;
  // What the example hides makes the design no taller.
  const sized =
    isRoot && design
      ? {
          ...model,
          nodes: model.nodes.map((item) =>
            exampleNode(item, {
              document: model,
              props: design.props,
              example: design.example,
            }),
          ),
        }
      : model;
  const hoverId = useId();
  const hoverable = following && hasHover(base);
  const { trigger, inside: hoverInside } = hoverScope(
    {
      id: hoverId,
      opens: following && shown.action !== undefined,
      hovers: hoverable,
      inherits: inheritsOnHover(base),
    },
    props.around,
  );
  const style: CSSProperties = {
    ...nodeStyle(sized, hovering ? hoveredNode(base) : base, {
      box,
      theme,
      window: previewed ? `${previewed.height}px` : null,
    }),
    // Drawn over it instead, so its contents stay where they are.
    ...(hovering &&
      base.appearance?.hover?.borderWidth !== undefined && {
        borderWidth: base.appearance.borderWidth,
        borderStyle: base.appearance.borderWidth ? 'solid' : undefined,
        borderColor: 'transparent',
      }),
    ...(fills &&
      fillWindowStyle(model, stated, { height: `${fills.height}px`, theme })),
    ...(part && { background: 'transparent', border: 'none', opacity: 1 }),
    // Hidden in this size class or state: it takes no space, as on the
    // published page.
    ...(shown.hidden && { display: 'none' }),
  };
  const pieces =
    shown.type === 'rectangle' || shown.type === 'text'
      ? textPieces(shown.links?.text)
      : undefined;
  // Links on words are the element's own; Placeholders only hides values.
  const ownWords =
    !placeholders ||
    !drawn?.some((part) => isValueLink(part) || isValueSource(part));
  // Props always show as props. Linked values are words until their text is
  // selected or one shows its name; the Placeholders view has the element's
  // own words instead.
  const words =
    editing &&
    drawn &&
    (node.type === 'text' || node.type === 'rectangle') &&
    (hasProps || (ownWords && (chips || named))) ? (
      <LinkedWords
        node={node}
        drawn={drawn}
        onChange={chips ? props.onChange : undefined}
      />
    ) : pieces ? (
      <TextPieces
        pieces={pieces}
        model={model}
        following={following}
        onFollow={props.onFollow}
      />
    ) : (
      text
    );

  // A stack chosen on its own shows its padding and gaps on hover.
  const spacing =
    !preview &&
    tool === 'select' &&
    !dragging &&
    props.selectedIds.length === 1 &&
    props.selectedIds[0] === node.id &&
    node.type === 'rectangle' &&
    node.layout.direction !== 'free';

  // While editing, a copy's contents are drawn but not there to choose.
  const inside = sealed &&
    !preview && {
      copy: true,
      preview: true,
      interactive: false,
      draft: null,
      editingId: null,
    };

  const bare =
    combined || part || ['text', 'image', 'icon', 'plugin'].includes(node.type);

  // Parts of a closed combined shape are not there to select.
  const hiddenPart = part && !entered && !selected;

  return (
    <div
      ref={copy ? undefined : sourceRef}
      data-element-id={copy ? undefined : node.id}
      data-prop-target={node.id}
      data-hover-id={following ? hoverId : undefined}
      data-row-copy={copy ? '' : undefined}
      inert={copy && props.interactive === false}
      data-hidden-part={hiddenPart ? '' : undefined}
      data-element-type={sealed ? 'component' : pictured ? 'image' : node.type}
      data-element-state={state && state.id !== 'ready' ? state.id : undefined}
      data-element-group={
        node.type === 'rectangle' && node.isGroup ? true : undefined
      }
      data-element-shape={combined ? node.operation : undefined}
      id={copy ? undefined : `element-${node.id}`}
      data-selected={selected ? true : undefined}
      style={style}
      tabIndex={preview || copy ? undefined : 0}
      role={preview || copy ? undefined : 'group'}
      aria-label={
        isRoot
          ? 'Page bounds'
          : `${sealed ? 'component' : elementName(node)} element`
      }
      onClick={(event) => {
        if (!preview) {
          event.stopPropagation();
          // Ctrl/Cmd-click selects the element itself, even inside a group.
          onSelect(
            event.ctrlKey || event.metaKey
              ? node.id
              : clickTarget(model, node.id, props.selectedIds),
            event.shiftKey,
          );
        }
      }}
      onDoubleClick={(event) => {
        const inner =
          !preview && tool === 'select' ? elementAt?.(event) : undefined;

        if (inner) {
          event.stopPropagation();
          onSelect(inner);
        }
      }}
      onKeyDown={(event) => {
        if (
          !preview &&
          event.target === event.currentTarget &&
          (event.key === 'Enter' || event.key === ' ')
        ) {
          event.preventDefault();
          // Keyboard users reached the element itself, so it is selected.
          onSelect(node.id, event.shiftKey);
        }
      }}
      className={cn(
        'box-border',
        background(isRoot, !!fills, bare),
        node.type === 'circle' && 'rounded-full',
        !preview && (tool === 'select' ? 'cursor-move' : 'cursor-crosshair'),
        !preview && 'outline outline-1 outline-border',
        !preview && entered && 'outline-dashed',
        hiddenPart && 'pointer-events-none outline-none',
        preview && part && 'invisible',
        selected && 'outline-2 outline-primary',
        loading && !indicator && 'animate-pulse',
        dragging && 'opacity-30',
        over && 'ring-2 ring-primary',
        // Elements without an action let clicks reach an ancestor's action.
        following &&
          (shown.action || (hoverable && props.around?.linked === undefined)
            ? 'pointer-events-auto'
            : 'pointer-events-none'),
      )}
    >
      {hoverable && <HoverRules id={hoverId} node={base} trigger={trigger} />}
      {hovering && !combined && <HoverBorder node={base} />}
      {dynamic && !hiddenPart && (
        <span
          className='pointer-events-none absolute top-0 left-0 z-10 flex -translate-y-full items-center gap-1 rounded-t bg-primary px-1.5 py-0.5 text-xs leading-tight whitespace-nowrap text-primary-foreground'
          style={{ zoom: 1 / scale }}
        >
          <Database aria-hidden className='size-3' />
          {list ? 'Repeating data' : 'Dynamic data'}
        </span>
      )}
      {!preview && !copy && stickyTop(stated, parent) !== undefined && (
        <span
          title='Stays in view'
          className='pointer-events-none absolute top-0 right-0 z-10 rounded-bl bg-primary p-0.5 text-primary-foreground'
          style={{ zoom: 1 / scale }}
        >
          <Pin aria-label='Stays in view' className='size-3' />
        </span>
      )}
      {/* Painted beneath children so the deepest action under the pointer wins. */}
      {following && shown.action && (
        <ActionLink
          action={shown.action}
          model={model}
          label={actionLabel(shown.action, node, shown)}
          className='absolute inset-0 h-full w-full cursor-pointer bg-transparent p-0 hover:bg-transparent'
          onFollow={props.onFollow}
        />
      )}
      {/* A combined shape inside another only lends it its outline. */}
      {combined && !part && (
        <svg
          data-shape-outline
          className='pointer-events-none absolute inset-0 size-full overflow-visible'
          viewBox={`0 0 ${node.width.mode === 'fixed' ? node.width.value : 0} ${node.height.mode === 'fixed' ? node.height.value : 0}`}
          preserveAspectRatio='none'
          aria-hidden='true'
        >
          <path
            d={outline}
            fill={paint.fill}
            stroke={paint.stroke}
            strokeWidth={paint.strokeWidth}
            fillRule='evenodd'
          />
        </svg>
      )}
      {node.type === 'rectangle' ? (
        <div
          ref={copy || sealed ? undefined : targetRef}
          data-node-children={copy || sealed ? undefined : node.id}
          data-prop-content=''
          tabIndex={
            preview && stated.type === 'rectangle' && stated.layout.scroll
              ? 0
              : undefined
          }
          className={cn(
            following && !node.layout.scroll && 'pointer-events-none',
            following && node.layout.scroll && 'pointer-events-auto',
            // An empty list without a design shows its template row dimmed.
            empty && 'opacity-50',
            indicator && 'invisible',
          )}
          style={{
            ...childrenStyle(
              stated.type === 'rectangle' ? stated : node,
              theme,
            ),
            ...(fills && fillWindowChildrenStyle(stated)),
          }}
        >
          {(text || chips || hasProps) && (
            <span className='pointer-events-none whitespace-pre-wrap'>
              {skeleton ? <SkeletonText /> : words}
            </span>
          )}
          <CanvasLoading loading={loading}>
            {list
              ? Array.from({ length: rows }, (_, row) => (
                  <CanvasRow
                    // biome-ignore lint/suspicious/noArrayIndexKey: rows are drawn in order.
                    key={row}
                    variable={list}
                    index={fallback ? -1 : row}
                  >
                    {children.map((child) => (
                      <CanvasElement
                        key={child.id}
                        {...props}
                        {...inside}
                        {...(row > 0 && { copy: true })}
                        around={hoverInside}
                        node={child}
                      />
                    ))}
                  </CanvasRow>
                ))
              : children.map((child) => (
                  <CanvasElement
                    key={child.id}
                    {...props}
                    {...inside}
                    around={hoverInside}
                    node={child}
                  />
                ))}
          </CanvasLoading>
          {spacing && <SpacingOverlay node={node} model={model} />}
          {line && (
            <div
              data-insertion-line
              className='pointer-events-none absolute z-10 rounded-full bg-primary'
              style={line}
            />
          )}
          {draft?.creating && draft.parentId === node.id && (
            <div
              data-drawing-preview
              className={cn(
                'pointer-events-none absolute border-2 border-primary bg-primary/15',
                tool === 'circle' && 'rounded-full',
              )}
              style={{
                left: draft.box.x,
                top: draft.box.y,
                width: draft.box.width,
                height: draft.box.height,
              }}
            />
          )}
        </div>
      ) : node.type === 'image' && skeleton ? (
        <div
          data-skeleton
          className={cn(
            'size-full rounded-sm bg-muted',
            indicator && 'invisible',
          )}
        />
      ) : node.type === 'image' ? (
        <CanvasImage node={shown.type === 'image' ? shown : node} />
      ) : node.type === 'text' && props.editingId === node.id ? (
        <TextEditor
          node={node}
          keepsWords={props.keepsWords}
          onDone={(next) => props.onEditDone?.(node, next)}
        />
      ) : node.type === 'text' && skeleton ? (
        <SkeletonText hidden={indicator !== undefined} />
      ) : pictured ? (
        <CanvasImage node={pictured} />
      ) : article !== undefined ? (
        <Article text={article} inert />
      ) : (
        node.type === 'text' &&
        (node.variant === 'heading' ? (
          <h2
            style={{
              fontSize: 'inherit',
              fontWeight: 'inherit',
              lineHeight: 'inherit',
            }}
            className='pointer-events-none whitespace-pre-wrap break-words'
          >
            {words}
          </h2>
        ) : (
          <p className='pointer-events-none whitespace-pre-wrap break-words'>
            {words}
          </p>
        ))
      )}
      {node.type === 'icon' && <CanvasIcon node={node} />}
      {node.type === 'plugin' && (
        <CanvasPluginElement
          node={shown.type === 'plugin' ? shown : node}
          isLive={
            following && !shown.action && props.around?.linked === undefined
          }
          onFollow={props.onFollow}
        />
      )}
      {indicator && <LoadingIndicator icon={indicator} />}
      {missing && (
        <div
          data-missing-component
          className='pointer-events-none absolute inset-0 flex items-center justify-center border border-dashed border-destructive p-2 text-center text-xs text-muted-foreground'
        >
          Missing component
        </div>
      )}
      {empty && (
        <div
          data-empty-message
          className='pointer-events-none absolute inset-0 flex items-center justify-center p-2 text-center text-xs text-muted-foreground'
        >
          Nothing to show yet
        </div>
      )}
      {selected &&
        !isRoot &&
        tool === 'select' &&
        props.selectedIds.length <= 1 && <ResizeHandles />}
      {selected &&
        !isRoot &&
        tool === 'select' &&
        props.selectedIds.length <= 1 &&
        props.onChange && (
          <RotateHandle
            node={interaction?.node ?? node}
            onChange={props.onChange}
          />
        )}
    </div>
  );
}

/** What kind of element it is, for people who can't see it. */
function elementName(node: PageNode) {
  return node.type === 'plugin' ? node.plugin.name : node.type;
}

/** What names the action of a whole element. */
function actionLabel(action: PageAction, node: PageNode, shown: PageNode) {
  if (action.type === 'navigate') {
    return node.name ?? 'Open page';
  }

  // Without words of its own, the plugin says what its action does.
  if (action.type === 'plugin') {
    return nodeText(shown);
  }

  if (shown.type === 'plugin') {
    return node.name ?? shown.plugin.name;
  }

  return node.name ?? (nodeText(shown) || 'Open link');
}

/** The background an element has until it is given a fill. */
function background(isRoot: boolean, fillsWindow: boolean, bare: boolean) {
  if (isRoot && fillsWindow) {
    // What published pages start from, whatever Studio's theme is.
    return 'bg-white font-[ui-sans-serif,system-ui,sans-serif] text-base leading-[normal] text-slate-900';
  }

  if (isRoot) {
    return 'bg-background shadow-sm';
  }

  return bare ? 'bg-transparent' : 'bg-slate-200';
}

/** A line of text that has not loaded yet, kept for its size when hidden. */
function SkeletonText({ hidden = false }: { hidden?: boolean }) {
  return (
    <span
      data-skeleton
      className={cn(
        'pointer-events-none inline-block h-[0.8em] w-full max-w-48 rounded-sm bg-muted align-middle',
        hidden && 'invisible',
      )}
    />
  );
}

/** The icon an element chose to show, centered, while its data loads. */
function LoadingIndicator({ icon }: { icon: LoaderIcon }) {
  const { icon: Icon, label, spins } = loaderIcons[icon];

  return (
    <div
      role='status'
      aria-label={`Loading: ${label}`}
      data-loading-indicator={icon}
      className='pointer-events-none absolute inset-0 flex items-center justify-center text-muted-foreground'
    >
      <Icon className={cn('size-5', spins && 'animate-spin')} />
    </div>
  );
}
