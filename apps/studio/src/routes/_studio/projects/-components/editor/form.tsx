import { useForm, useStore } from '@tanstack/react-form';
import { useHotkey } from '@tanstack/react-hotkeys';
import { useDebouncer } from '@tanstack/react-pacer';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Link,
  useBlocker,
  useNavigate,
  useRouter,
  useSearch,
} from '@tanstack/react-router';
import {
  adapts,
  builtinState,
  type Component,
  type ComponentsDocument,
  type CopyNode,
  cascadesFrom,
  componentProp,
  createVariable,
  currentPageDocument,
  homePageId,
  type IconRef,
  maximumPageNodes,
  type PageConversionNote,
  type PageDocument,
  type PageNode,
  type PropValue,
  pageAddress,
  pageDescription,
  pageDocument,
  pageName,
  pageTitle,
  removeElement,
  slugFromName,
  type VariableSource,
} from '@texivora/kernel';
import {
  parseQuery,
  type Query,
  type QueryCollection,
} from '@texivora/queries';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@texivora/ui/components/alert-dialog';
import { Button } from '@texivora/ui/components/button';
import { Field, FieldError, FieldLabel } from '@texivora/ui/components/field';
import { Input } from '@texivora/ui/components/input';
import { Sidebar, SidebarProvider } from '@texivora/ui/components/sidebar';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@texivora/ui/components/tabs';
import { Textarea } from '@texivora/ui/components/textarea';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import { dequal } from 'dequal';
import {
  ArrowLeft,
  Component as ComponentIcon,
  PanelBottomClose,
  PanelRight,
  Redo2,
  Save,
  Undo2,
} from 'lucide-react';
import {
  type ComponentProps,
  type CSSProperties,
  startTransition,
  useEffect,
  useLayoutEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
} from 'react';
import { z } from 'zod';
import { getPage, savePage } from '../../../../../server/functions';
import { StudioHeaderSlot } from '../../../-components/shell/header';
import { useStudioTabs } from '../../../-components/tabs/state';
import { appearanceQueryOptions } from '../../../-utils/appearance';
import { hasOpenDialog, studioKeys } from '../../../-utils/keybindings';
import { notify } from '../../../-utils/notify';
import { usePageSession } from '../../../-utils/studio-session';
import { useCollections } from '../../-hooks/collections';
import { useComponents } from '../../-hooks/components';
import { useLinkableVariables } from '../../-hooks/linkable-variables';
import { useNarrowPane } from '../../-hooks/narrow-pane';
import { useDockedVariable, useQueryDock } from '../../-hooks/query-dock';
import { useSaveVariables } from '../../-hooks/variables';
import {
  arrangeableCount,
  arrangeLayers,
  isArrangeAction,
} from '../../-utils/alignment';
import type { DraggedAsset } from '../../-utils/asset-files';
import { fillCopy } from '../../-utils/component-fill';
import { syncProps } from '../../-utils/component-props';
import {
  componentPage,
  componentsQueryOptions,
  type EditorPage,
  saveComponentDesign,
} from '../../-utils/components';
import {
  emptyHistory,
  type HistoryStep,
  joinChange,
  type PageHistory,
  type PageVersion,
  pageHistory,
  recordChange,
  setPageHistory,
  travelHistory,
} from '../../-utils/history';
import {
  addCollectionList,
  addCopy,
  addElement,
  addIcon,
  addImage,
  type CanvasTool,
  changeLayoutDirection,
  type DrawnType,
  groupLayers,
  measureLayers,
  moveInFlow,
  reorderLayer,
  stretchChildren,
  ungroupLayers,
} from '../../-utils/layers';
import {
  copyElementId,
  editOpenCopy,
  type OpenCopy,
  openCopy,
  selectedInside,
} from '../../-utils/open-copy';
import {
  moveElement,
  pageFormValues,
  pageQueryOptions,
  pagesQueryOptions,
} from '../../-utils/pages';
import { offerPublishing, releasesQueryOptions } from '../../-utils/releases';
import { duplicateSelection, selectionRoots } from '../../-utils/selection';
import {
  canCombine,
  combineLayers,
  fitCombinedShapes,
  isShapeAction,
  resizeCombinedShape,
  shapeOperationOf,
} from '../../-utils/shapes';
import {
  adaptedGroups,
  editInSizeClass,
  keepOwnValues,
  overriddenGroups,
  resetOverride,
  setHidden,
  shownElsewhere,
} from '../../-utils/size-overrides';
import { previewDocument, sizeClassLabels } from '../../-utils/size-preview';
import { splitSearch } from '../../-utils/split';
import {
  editInAutomaticState,
  editInElementState,
  previewElementState,
} from '../../-utils/state-overrides';
import { insertValue } from '../../-utils/text-template';
import type { SavedElement } from '../../-utils/tokens';
import { allItemsSql, variableNameFrom } from '../../-utils/variables';
import { useAssetUpload } from '../assets/library';
import { VariableQueryView } from '../query/variable-query-view';
import {
  QueryWorkbenchSection,
  VariableQueryWorkbench,
} from '../query/workbench';
import { InvalidEditError, useAutosave } from './autosave';
import { AutosaveStatus } from './autosave-status';
import { CanvasBoundary } from './canvas/boundary';
import {
  type CanvasDrop,
  type DroppedImages,
  dropContainer,
} from './canvas/content-drop';
import type { SelectionAction } from './canvas/menu';
import { CanvasDragPreview } from './canvas/preview';
import { useSizePreview } from './canvas/size';
import { PageCanvas } from './canvas/surface';
import { SizeClassCanvasTheme } from './canvas/theme';
import { noTokenViews, TokenViewContext } from './canvas/token-view';
import { CopyDesignContext, useCopyDesign } from './components/copy-design';
import { CopyPropsEditor } from './components/copy-props-editor';
import { ComponentDesignContext } from './components/design';
import { ComponentDetails } from './components/details';
import { PropsEditor } from './components/props-editor';
import { HoverDesignContext } from './hover-design';
import { ElementInspector, type ElementVisibility } from './inspector';
import { ItemPageControls } from './item-page';
import { EditorLayers } from './layers';
import {
  type InspectorSizeClass,
  InspectorSizeClassProvider,
} from './override-marker';
import { PageSwitcher } from './page-switcher';
import { SelectionInspector } from './selection';
import { Shortcut } from './shortcut';
import { useStatePreview } from './states/preview';
import { PageSourceContext } from './states/source';
import { StateSwitcher } from './states/switcher';
import { ToolButton } from './tool-button';
import { EditorToolbar } from './toolbar';
import { EditorVariables } from './variables/panel';
import { EditorViews } from './views';
import { InspectorWidget } from './widget';

/** What publishing did after a save: null when it was not attempted. */
type AutoPublishResult = Awaited<ReturnType<typeof savePage>>['autoPublish'];

const conversionMessages: Record<PageConversionNote['kind'], string> = {
  droppedLink: 'Links to layers that no longer exist were removed.',
  droppedList:
    'Containers no longer repeat for a list. Make a component of their contents and fill it from the variable.',
  viewportLength: 'Sizes in vw or vh are now fixed pixels.',
  relativeSpacing: 'Percentage spacing is now fixed pixels.',
};

/** What converting this page from an older format changed, in one sentence each. */
/**
 * The width the canvas gives a parent's children, inside its padding and
 * content column, or undefined when the parent is not on screen. Layout
 * sizes ignore the canvas zoom.
 */
function measuredContentWidth(parentId: string) {
  const container = window.document.querySelector<HTMLElement>(
    `[data-node-children="${CSS.escape(parentId)}"]`,
  );

  if (!container) {
    return undefined;
  }

  const style = getComputedStyle(container);

  return (
    container.clientWidth -
    Number.parseFloat(style.paddingLeft) -
    Number.parseFloat(style.paddingRight)
  );
}

function conversionSummary(notes: PageConversionNote[]) {
  return [...new Set(notes.map((note) => note.kind))].map(
    (kind) => conversionMessages[kind],
  );
}

/**
 * Form values with their page read as the current version, since a tab's
 * draft can hold a page from before the format last changed.
 */
function currentValues<T extends { document: unknown }>(values: T): T {
  const parsed = pageDocument.safeParse(values.document);

  return parsed.success ? { ...values, document: parsed.data } : values;
}

const formSchema = z.object({
  name: pageName,
  document: currentPageDocument,
  slug: pageAddress.or(z.literal('')),
  title: pageTitle,
  description: pageDescription,
  /** A component's props, edited with its main design. */
  props: z.array(componentProp),
});

/** Form values for what the editor edits, with a component's props. */
function editorValues(page: EditorPage): z.infer<typeof formSchema> {
  return {
    ...pageFormValues(page),
    props: page.props ?? [],
  };
}

type EditorValues = ReturnType<typeof editorValues>;

/** What is saved: the values the server has, and their revision. */
type SavedPage = {
  baseline: EditorValues;
  revision: number;
  /**
   * The edited values that count as saved. Saving may tidy what was typed,
   * such as a trailing space, which the form keeps while it is edited.
   */
  submitted: string;
};

function savedPage(
  baseline: EditorValues,
  revision: number,
  submitted = baseline,
): SavedPage {
  return { baseline, revision, submitted: JSON.stringify(submitted) };
}

function isUnsaved(values: EditorValues, saved: SavedPage) {
  const current = JSON.stringify(values);

  return (
    current !== saved.submitted && current !== JSON.stringify(saved.baseline)
  );
}

/** The component a location's editor shows instead of its page. */
function editedComponent(search: object) {
  return 'component' in search ? search.component : undefined;
}

function opensPublishing(search: object) {
  return 'panel' in search && search.panel === 'publish';
}

export function PageEditorForm({
  initialPage,
  kind = 'page',
  preview: previewView,
  inspector,
  onSelect,
  onPreview,
  onInspector,
  onQuickInspector,
  canvasMode,
  zoom,
  onCanvasMode,
  onZoom,
  onFocusPage,
  onSelection,
}: {
  initialPage: EditorPage;
  /** A page, or a component's main design. */
  kind?: 'page' | 'component';
  preview: boolean;
  inspector: 'open' | 'closed' | 'floating';
  canvasMode: 'page' | 'overview' | 'split';
  zoom?: number | undefined;
  onFocusPage: (id: string, node?: string) => void;
  onSelection: (ids: string[]) => void;
  onCanvasMode: (mode: 'page' | 'overview') => void;
  onZoom: (zoom: number | undefined) => void;
  onSelect: (id: string) => void;
  onPreview: () => void;
  onInspector: (next?: 'open' | 'closed') => Promise<void>;
  onQuickInspector: (open: boolean) => void;
}) {
  const { selection: selectedIds = [] } = usePageSession(
    initialPage.applicationId,
    initialPage.id,
  );
  const selectedId = selectedIds.at(-1);
  const queryClient = useQueryClient();
  const collections = useCollections();
  const { data: pages } = useQuery({
    ...pagesQueryOptions(initialPage.applicationId, initialPage.partId),
    enabled: kind === 'page',
  });
  const linkableVariables = useLinkableVariables();
  const saveVariables = useSaveVariables();
  const listQueries = useRef(
    new Map<string, { query: Query; onSaved: () => void }>(),
  );
  const listSave = useRef<Promise<unknown> | undefined>(undefined);
  const saveListQueries = useDebouncer(
    () => {
      void startListSave()?.catch(() => undefined);
    },
    { wait: 400, onUnmount: (debouncer) => debouncer.flush() },
  );

  async function persistListQueries() {
    while (listQueries.current.size > 0) {
      const changes = new Map(listQueries.current);
      listQueries.current.clear();

      try {
        await saveVariables.mutateAsync((current) => ({
          ...current,
          variables: current.variables.map((item) => {
            const update = changes.get(item.id);

            return update && item.source.type === 'query'
              ? {
                  ...item,
                  source: {
                    ...item.source,
                    query: JSON.parse(JSON.stringify(update.query)),
                  },
                }
              : item;
          }),
        }));
      } catch (cause) {
        for (const [id, change] of changes) {
          if (!listQueries.current.has(id)) {
            listQueries.current.set(id, change);
          }
        }

        throw cause;
      }

      for (const change of changes.values()) {
        change.onSaved();
      }
    }
  }

  function startListSave() {
    if (!listSave.current && listQueries.current.size > 0) {
      listSave.current = persistListQueries().finally(() => {
        listSave.current = undefined;
      });
    }

    return listSave.current;
  }

  function queueListQuery(id: string, query: Query, onSaved: () => void) {
    listQueries.current.set(id, { query, onSaved });
    saveListQueries.maybeExecute();
  }

  async function flushListQueries() {
    saveListQueries.cancel();
    await startListSave();
  }

  const router = useRouter();
  const [elementPanel, setElementPanel] = useState<string>();
  const { document: savedComponents } = useComponents();

  function closeProps() {
    setElementPanel(undefined);
  }

  const navigate = useNavigate();
  const [visibleInspector, setVisibleInspector] = useOptimistic(inspector);
  const sizes = useSizePreview(initialPage.applicationId, initialPage.partId);
  const preview = previewView;
  const sizeLabel = sizeClassLabels[sizes.size];

  function toggleInspector() {
    const next = visibleInspector === 'open' ? 'closed' : 'open';
    startTransition(async () => {
      setVisibleInspector(next);
      await onInspector(next);
    });
  }

  const tabs = useStudioTabs();
  const draftKey = `${initialPage.applicationId}/${initialPage.id}`;
  const cachedDraft = tabs.getDraft(draftKey);
  // Drafts from before page details existed lack them.
  const [saved, setSaved] = useState(() =>
    savedPage(
      currentValues({
        ...editorValues(initialPage),
        ...cachedDraft?.baseline,
      }),
      cachedDraft?.revision ?? initialPage.revision,
    ),
  );
  // Saves can follow one another before a render shows the first.
  const latestSaved = useRef(saved);
  const { baseline } = saved;
  const formId = `page-editor-${initialPage.id}`;
  // Companion boards render their own surfaces, so measure this canvas directly.
  const surfaceRef = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<CanvasTool>('select');
  const [error, setError] = useState('');
  const [history, setLocalHistory] = useState<PageHistory>(() =>
    pageHistory(draftKey),
  );
  // When the last change was recorded, so a burst of edits, such as typing a
  // number, undoes as one step.
  const lastChange = useRef({ at: 0, target: '' });
  const [conversion, setConversion] = useState(() =>
    conversionSummary(initialPage.conversionNotes),
  );
  const [reloading, setReloading] = useState(false);
  const [initialValues, setInitialValues] = useState(() =>
    currentValues({
      ...editorValues(initialPage),
      ...cachedDraft?.values,
    }),
  );
  const form = useForm({
    defaultValues: initialValues,
    listeners: {
      onChange: ({ formApi }) =>
        tabs.setDraft(draftKey, {
          values: formApi.state.values,
          baseline: latestSaved.current.baseline,
          revision: latestSaved.current.revision,
          selection: selectedIds,
        }),
    },
    validators: { onSubmit: formSchema },
    onSubmit: async ({ value }) => {
      setError('');

      try {
        const { page, autoPublish } = await persist(value, false);
        showSaved(page);

        if (kind === 'page') {
          await afterSave(page.applicationId, autoPublish);
        }
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : `Unable to save this ${kind}. Try again.`,
        );
      }
    },
  });

  function dropVariable(targetId: string, variableId: string) {
    const target = document.nodes.find((item) => item.id === targetId);
    const variable = linkableVariables.find(
      (item) => item.variable.id === variableId,
    );

    if (!target || !variable || target.parentId === null) {
      return;
    }

    if (target.type === 'component') {
      const component = savedComponents.components.find(
        (item) => item.id === target.component,
      );

      if (
        component &&
        update(fillCopy(document, target.id, component, variable))
      ) {
        select(target.id);
      }

      return;
    }

    const columns = variable.columns.filter((item) =>
      target.type === 'image'
        ? item.type === 'image'
        : !['image', 'link', 'reference'].includes(item.type),
    );
    const column = columns.find((item) => item.field) ?? columns[0];

    if (!column) {
      return;
    }

    const link = { variable: variableId, column: column.key };
    let next: PageNode | undefined;

    if (target.type === 'image') {
      next = { ...target, links: { ...target.links, image: link } };
    } else if (
      target.type === 'text' ||
      (target.type === 'rectangle' &&
        !target.list &&
        !target.isGroup &&
        !target.operation)
    ) {
      next = insertValue(target, link, null);
    }

    if (
      next &&
      update({
        ...document,
        nodes: document.nodes.map((item) =>
          item.id === target.id ? next : item,
        ),
      })
    ) {
      select(target.id);
    }
  }

  function markSaved(next: SavedPage) {
    latestSaved.current = next;
    setSaved(next);
  }

  /** Shows a page as saved, in place of what was being edited. */
  function showSaved(page: EditorPage) {
    const next = editorValues(page);
    markSaved(savedPage(next, page.revision));
    setInitialValues(next);
    form.reset(next);
    tabs.setDraft(draftKey, undefined);
  }

  /** Saves values over the page or component as last saved or loaded. */
  async function persist(value: EditorValues, autosave: boolean) {
    const { baseline, revision } = latestSaved.current;

    if (kind === 'component') {
      // Each prop's default is what its element shows in the design.
      const synced = syncProps(value.document, value.props);
      const result = await saveComponentDesign(
        queryClient,
        initialPage.applicationId,
        initialPage.id,
        { name: value.name, ...synced },
        {
          name: baseline.name,
          design: baseline.document,
          props: baseline.props,
        },
        autosave,
      );

      return {
        page: savedComponent(result.components, result.revision),
        autoPublish: null,
      };
    }

    await flushListQueries();
    // The page can name props that its component does not have yet.
    await copyDesign.save();

    const { autoPublish, ...page } = await savePage({
      data: {
        projectId: initialPage.applicationId,
        partId: initialPage.partId,
        pageId: initialPage.id,
        expectedRevision: revision,
        name: value.name,
        document: value.document,
        slug: value.slug,
        title: value.title,
        description: value.description,
        autosave,
      },
    });
    queryClient.setQueryData(
      pageQueryOptions(page.applicationId, page.partId, page.id).queryKey,
      page,
    );
    await queryClient.invalidateQueries({
      queryKey: pagesQueryOptions(page.applicationId, page.partId).queryKey,
    });

    return { page, autoPublish };
  }

  /** This component in the project's components, as the editor edits it. */
  function savedComponent(components: ComponentsDocument, at: number) {
    const component = components.components.find(
      (item) => item.id === initialPage.id,
    );

    if (!component) {
      throw new Error('This component was deleted.');
    }

    return componentPage(
      initialPage.applicationId,
      initialPage.partId,
      component,
      at,
    );
  }

  /** Saves without touching the form, which may be edited meanwhile. */
  async function saveQuietly(submitted: EditorValues) {
    const parsed = formSchema.safeParse(submitted);

    if (!parsed.success) {
      throw new InvalidEditError(
        parsed.error.issues[0]?.message ?? 'This page is invalid.',
      );
    }

    const { page } = await persist(parsed.data, true);
    const next = savedPage(editorValues(page), page.revision, submitted);
    const values = form.state.values;
    markSaved(next);
    tabs.setDraft(
      draftKey,
      isUnsaved(values, next)
        ? {
            values,
            baseline: next.baseline,
            revision: next.revision,
            selection: selectedIds,
          }
        : undefined,
    );
  }

  // Keeps publishing current, and offers it on the first save of a project
  // that has never been published.
  async function afterSave(projectId: string, autoPublish: AutoPublishResult) {
    if (autoPublish?.published) {
      notify.success(
        'Saved and published',
        `Release #${autoPublish.releaseNumber} is live.`,
      );
    } else if (autoPublish) {
      notify.error(
        'Saved, but the site was not published',
        autoPublish.message,
      );
    }

    const releases = await queryClient
      .fetchQuery(releasesQueryOptions(projectId, initialPage.partId))
      .catch(() => null);

    if (
      releases?.sitesUrl &&
      releases.releases.length === 0 &&
      !hasOpenDialog() &&
      offerPublishing(projectId)
    ) {
      await navigate({
        to: '.',
        resetScroll: false,
        search: (previous) => ({ ...previous, panel: 'publish' }),
      });
    }
  }

  // The page as saved in the form, with every size class's overrides.
  const source = useStore(form.store, (state) => state.values.document);
  // The page as it looks in the size class being edited.
  const sized = useMemo(
    () => previewDocument(source, sizes.size, sizes.base, sizes.theme),
    [source, sizes.size, sizes.base, sizes.theme],
  );
  const statePreview = useStatePreview();
  // Designing an element's state edits its overrides; Ready edits the page.
  // A built-in state is chosen by its kind, and has a design once edited.
  // A state undone or removed since it was chosen is no longer designed.
  const stateOwner = source.nodes.find(
    (node) => node.id === statePreview?.owner,
  );
  const designedState = stateOwner?.states?.find(
    (state) =>
      state.id === statePreview?.state || state.kind === statePreview?.state,
  );
  const designing = useMemo(
    () =>
      designedState && stateOwner
        ? { owner: stateOwner.id, state: designedState.id }
        : undefined,
    [designedState, stateOwner],
  );
  // Choosing a built-in state with no design shows it automatically; the
  // first edit gives it a design.
  const automatic = builtinState.safeParse(statePreview?.state);
  const undesigned =
    stateOwner && automatic.success && !designedState
      ? { owner: stateOwner, kind: automatic.data }
      : undefined;
  // The page as it looks in the size class and state being edited.
  const shownPage = useMemo(
    () => previewElementState(sized, designing),
    [sized, designing],
  );
  const [pendingDelete, setPendingDelete] = useState<string[] | null>(null);
  const [layout, setLayout] = useState<HTMLDivElement | null>(null);
  const narrow = useNarrowPane(layout);
  const dock = useQueryDock();
  const { variableId: dockedVariable } = useDockedVariable();
  // Stacked under the canvas, a docked query and the inspector take turns.
  const tabbed = narrow && dock.open && visibleInspector === 'open' && !preview;
  const values = useStore(form.store, (state) => state.values);
  const dirty = isUnsaved(values, saved);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const disabled = submitting || reloading;
  // On unless turned off; unknown, it waits, so it never saves unasked.
  const autosaves = useQuery(appearanceQueryOptions).data?.autosave ?? false;
  const autosave = useAutosave({
    enabled: autosaves && !disabled,
    values,
    getValues: () => form.state.values,
    isChanged: (current) => isUnsaved(current, latestSaved.current),
    save: saveQuietly,
  });
  const problem =
    error ||
    // Undoing the edits that failed leaves nothing to report.
    (dirty && autosave.failure && autosave.failure.kind !== 'offline'
      ? autosave.failure.message
      : '');
  // The copy that is selected, or that holds what is. The elements inside a
  // copy are part of its component, whose changes are kept apart.
  const entered = preview ? undefined : selectedInside(shownPage, selectedIds);
  const activeCopy =
    entered ??
    shownPage.nodes.find(
      (node): node is CopyNode =>
        node.type === 'component' && node.id === selectedId,
    );
  const copyDesign = useCopyDesign({
    projectId: initialPage.applicationId,
    components: savedComponents.components,
    componentId: activeCopy?.component,
    copyId: activeCopy?.id,
    autosaves,
    record: (component) => record(component.id, { component }),
  });
  const placeholders = useSearch({ strict: false }).placeholders === true;
  const [tokenViews, setTokenViews] = useState(noTokenViews);

  // The header's button sets every prop and value, over earlier choices.
  if (tokenViews.placeholders !== placeholders) {
    setTokenViews({ placeholders, views: {} });
  }

  const selectedComponent = copyDesign.component;
  const open = useMemo(
    () =>
      entered &&
      selectedComponent?.design.nodes.some((node) =>
        selectedIds.includes(`${entered.id}-${node.id}`),
      )
        ? openCopy(
            shownPage,
            entered,
            selectedComponent,
            sizes.size,
            sizes.base,
          )
        : undefined,
    [
      entered,
      selectedComponent,
      selectedIds,
      shownPage,
      sizes.size,
      sizes.base,
    ],
  );
  // Everything edits this, and update writes the changes back to the source,
  // or to the component of the copy that is open.
  const document = open?.document ?? shownPage;
  const selected =
    document.nodes.find((node) => node.id === selectedId) ??
    document.nodes.find((node) => node.parentId === null)!;
  const [hovered, setHovered] = useState<string | null>(null);

  // Selecting something else goes back to its normal look.
  if (hovered && (hovered !== selected.id || selectedIds.length > 1)) {
    setHovered(null);
  }

  const showProps =
    elementPanel === 'props' &&
    !preview &&
    (kind === 'component' || selectedComponent);
  /** What elements added inside the open copy are called on the page. */
  const addedIds = useRef<ReadonlyMap<string, string>>(new Map());
  const blocker = useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      const leaving = current.pathname !== next.pathname;
      const switching = leaving && tabs.isSwitching(next.pathname);

      // What is edited is saved before something else takes its place.
      if (
        leaving ||
        editedComponent(current.search) !== editedComponent(next.search)
      ) {
        await copyDesign.flush();
        await autosave.flush();
      }

      return (
        leaving &&
        !switching &&
        isUnsaved(form.state.values, latestSaved.current)
      );
    },
    // Drafts are kept as tab drafts, and the Studio shell warns before the
    // browser leaves with any, so a refresh Studio confirmed is not asked
    // about twice.
    enableBeforeUnload: false,
    withResolver: true,
  });
  // Publishing uses what is saved, so it opens once everything is. What could
  // not be saved says so itself.
  useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      if (opensPublishing(current.search) || !opensPublishing(next.search)) {
        return false;
      }

      const complete = await copyDesign.flush();
      const listsSaved = await flushListQueries().then(
        () => true,
        () => false,
      );
      await autosave.flush();

      return !complete || !listsSaved;
    },
    enableBeforeUnload: false,
  });

  function setHistory(next: PageHistory) {
    setLocalHistory(next);
    setPageHistory(draftKey, next);
  }

  /**
   * Records what a change replaces. Changes to one thing that follow each
   * other closely, such as typing a number, undo as one step.
   */
  function record(target: string, replaced: HistoryStep) {
    const now = Date.now();
    const last = lastChange.current;

    if (now - last.at > 500 || last.target !== target) {
      setHistory(recordChange(pageHistory(draftKey), replaced));
    }

    lastChange.current = { at: now, target };
  }

  /** The page being edited, with a component's props, as it is now. */
  function pageVersion(): PageVersion {
    return { document: source, props: form.state.values.props };
  }

  /**
   * Writes an edit into the state being designed, giving a state shown
   * automatically its design first, or else into the size class.
   */
  function writeEdit(edited: PageDocument) {
    if (undesigned) {
      return editInAutomaticState(
        source,
        sized,
        shownPage,
        edited,
        undesigned.owner,
        undesigned.kind,
      );
    }

    if (designing) {
      return editInElementState(source, sized, shownPage, edited, designing);
    }

    return editInSizeClass(
      source,
      shownPage,
      edited,
      sizes.size,
      sizes.base,
      sizes.theme,
    );
  }

  /** Applies a change made to the page as this size class shows it. */
  function update(value: PageDocument) {
    const edited = fitCombinedShapes(value);

    return open ? updateInside(open, edited) : updatePage(edited);
  }

  /** Applies a change made with a copy open to its component and the page. */
  function updateInside(open: OpenCopy, edited: PageDocument) {
    const change = editOpenCopy(open, edited, sizes.size, sizes.base);

    if (typeof change === 'string') {
      setError(change);

      return false;
    }

    addedIds.current = change.ids;

    if (change.design) {
      const parsed = pageDocument.safeParse(change.design);

      if (!parsed.success) {
        setError(
          parsed.error.issues[0]?.message ?? 'This component is invalid.',
        );

        return false;
      }

      setError('');
      copyDesign.commit(parsed.data);
    }

    return (
      dequal(change.page, shownPage) ||
      updatePage(change.page, change.design !== undefined)
    );
  }

  /** Selects what an edit just added, wherever it went. */
  function selectAdded(ids: string[]) {
    onSelection(ids.map((id) => addedIds.current.get(id) ?? id));
  }

  function updatePage(edited: PageDocument, joined = false) {
    const written = writeEdit(edited);

    if (!written.document) {
      setError(written.error);

      return false;
    }

    return commit(written.document, joined);
  }

  /**
   * Keeps a new version of the page, with every size class. `joined` makes
   * it one step to undo with the change to a component just before it.
   */
  function commit(value: PageDocument, joined = false) {
    const parsed = pageDocument.safeParse(value);

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'This page is invalid.');

      return false;
    }

    // Changes that change nothing, such as choosing the current alignment,
    // leave the history and what can be redone alone.
    if (JSON.stringify(parsed.data) === JSON.stringify(source)) {
      return true;
    }

    if (joined) {
      setHistory(joinChange(pageHistory(draftKey), { page: pageVersion() }));
    } else {
      record('page', { page: pageVersion() });
    }

    show(parsed.data);

    return true;
  }

  // The page and commit of the latest render, for work that finishes later.
  const latestSource = useRef({ document: source, commit });
  useLayoutEffect(() => {
    latestSource.current = { document: source, commit };
  });

  /** Shows a version of the page and keeps it as the tab's draft. */
  function show(value: PageDocument) {
    setError('');
    form.setFieldValue('document', value);
    tabs.setDraft(draftKey, {
      values: { ...form.state.values, document: value },
      baseline: latestSaved.current.baseline,
      revision: latestSaved.current.revision,
      selection: selectedIds,
    });
  }

  /** What is still there of the selection; a copy in place of its contents. */
  function remaining(document: PageDocument) {
    const ids = selectedIds.flatMap((id) => {
      if (document.nodes.some((node) => node.id === id)) {
        return [id];
      }

      const copy = selectedInside(document, [id]);
      const design = copy && copyDesign.version(copy.component)?.design;

      if (!copy || !design) {
        return [];
      }

      return design.nodes.some((node) => `${copy.id}-${node.id}` === id)
        ? [id]
        : [copy.id];
    });

    return [...new Set(ids)];
  }

  /**
   * Steps through changes in the order they were made, to the page or to the
   * components edited on it, keeping what is still selected.
   */
  function travel(direction: 'undo' | 'redo') {
    // Dialogs keep their keys; the page behind them stays as it is.
    if (hasOpenDialog()) {
      return;
    }

    const result = travelHistory(pageHistory(draftKey), direction, (step) => ({
      page: step.page && pageVersion(),
      component: step.component && copyDesign.version(step.component.id),
    }));

    if (!result) {
      return;
    }

    const { page, component } = result.step;
    lastChange.current = { at: 0, target: '' };
    setHistory(result.history);

    if (component) {
      copyDesign.restore(component);
    }

    if (page) {
      form.setFieldValue('props', page.props);
      show(page.document);
    }

    const ids = remaining(page?.document ?? source);

    if (!dequal(ids, selectedIds)) {
      onSelection(ids);
    }
  }

  function add(
    parentId: string,
    type: DrawnType,
    box: { x: number; y: number; width: number; height: number },
    index?: number,
  ) {
    const result = addElement(document, parentId, type, box, index);

    if (!update(result.document)) {
      return undefined;
    }

    setTool('select');
    selectAdded([result.id]);

    return addedIds.current.get(result.id) ?? result.id;
  }

  /**
   * Adds library images where they were dropped, each a little below and to
   * the right of the one before, and selects the last.
   */
  function addImages(drop: CanvasDrop, images: DraggedAsset[]) {
    let next = document;
    let last: string | undefined;
    const available = measuredContentWidth(drop.parentId);

    images.forEach((image, at) => {
      const result = addImage(
        next,
        drop.parentId,
        image,
        { x: drop.point.x + at * 24, y: drop.point.y + at * 24 },
        drop.index === undefined ? undefined : drop.index + at,
        available,
      );
      next = result.document;
      last = result.id;
    });

    if (!last || !update(next)) {
      return;
    }

    setTool('select');
    selectAdded([last]);
  }

  // Uploads finish after later edits, so they place images on the page as
  // it is then.
  const placeImages = useRef(addImages);

  useEffect(() => {
    placeImages.current = addImages;
  });

  const { uploadFiles } = useAssetUpload();

  /** Places a dropped library image, or uploads dropped files first. */
  async function dropImages(drop: CanvasDrop, dropped: DroppedImages) {
    if ('asset' in dropped) {
      addImages(drop, [dropped.asset]);

      return;
    }

    const added = await uploadFiles(dropped.files);

    placeImages.current(
      drop,
      added.map((asset) => ({
        assetId: asset.id,
        name: asset.name,
        width: asset.width,
        height: asset.height,
      })),
    );
  }

  /** Places an image from the toolbar in the selected container, or the page. */
  function placeImage(image: DraggedAsset) {
    const container =
      dropContainer(document, selected.id) ??
      document.nodes.find((node) => node.parentId === null)!;

    addImages(
      { parentId: container.id, point: { x: 40, y: 40 }, index: undefined },
      [image],
    );
  }

  /** Places an icon in the selected container, or the page. */
  function placeIcon(icon: IconRef) {
    const container =
      dropContainer(document, selected.id) ??
      document.nodes.find((node) => node.parentId === null)!;
    const placed = addIcon(document, container.id, icon, { x: 40, y: 40 });

    if (update(placed.document)) {
      selectAdded([placed.id]);
    }
  }

  /** Places a copy of a component in the selected container, or the page. */
  function placeComponent(component: Component) {
    const container =
      dropContainer(document, selected.id) ??
      document.nodes.find((node) => node.parentId === null)!;
    const placed = addCopy(document, container.id, component, {
      x: 40,
      y: 40,
    });

    if (update(placed.document)) {
      selectAdded([placed.id]);
    }
  }

  /**
   * Places a list of a collection's items in the selected container, or the
   * page, with a new variable of all its items for the page to read.
   */
  async function placeCollection(
    collection: QueryCollection,
    drop?: CanvasDrop,
  ) {
    const parsed = parseQuery(allItemsSql(collection), collections);

    if (!parsed.query) {
      return;
    }

    const source: VariableSource = {
      type: 'query',
      query: JSON.parse(JSON.stringify(parsed.query)),
      inputs: {},
    };

    // A page that cannot take the list gets no variable for it either.
    if (!listPlacement(collection, '', drop)) {
      notify.error(
        'The list does not fit',
        `A page holds up to ${maximumPageNodes} elements.`,
      );

      return;
    }

    let variable = '';

    await saveVariables.mutateAsync((current) => {
      const created = createVariable(
        current,
        variableNameFrom(collection.slug),
        source,
        initialPage.id,
      );
      variable = created.id;

      return { ...current, variables: [...current.variables, created] };
    });
    placeList.current(collection, variable, drop);
  }

  /**
   * The page with a list of `collection` in the selected container, or the
   * page itself; undefined when the page has no room for it.
   */
  function listPlacement(
    collection: QueryCollection,
    variable: string,
    drop?: CanvasDrop,
  ) {
    const container =
      dropContainer(document, drop?.parentId ?? selected.id) ??
      document.nodes.find((node) => node.parentId === null)!;
    const placed = addCollectionList(
      document,
      container.id,
      collection,
      variable,
      drop?.point ?? { x: 40, y: 40 },
      drop?.index,
    );

    return placed.document.nodes.length > maximumPageNodes ? undefined : placed;
  }

  /** Puts a list of `collection` reading `variable` on the page as it is. */
  function addList(
    collection: QueryCollection,
    variable: string,
    drop?: CanvasDrop,
  ) {
    const placed = listPlacement(collection, variable, drop);

    if (placed && update(placed.document)) {
      selectAdded([placed.id]);
    }
  }

  // Saving the variable finishes after later edits, so the list goes onto
  // the page as it is then.
  const placeList = useRef(addList);

  useEffect(() => {
    placeList.current = addList;
  });

  /** The page or component as saved now. */
  async function loadSaved(): Promise<EditorPage> {
    if (kind === 'component') {
      const latest = await queryClient.fetchQuery({
        ...componentsQueryOptions(initialPage.applicationId),
        staleTime: 0,
      });

      return savedComponent(latest.components, latest.revision);
    }

    const page = await getPage({
      data: {
        projectId: initialPage.applicationId,
        partId: initialPage.partId,
        pageId: initialPage.id,
      },
    });
    queryClient.setQueryData(
      pageQueryOptions(page.applicationId, page.partId, page.id).queryKey,
      page,
    );

    return page;
  }

  async function reload() {
    setReloading(true);

    try {
      showSaved(await loadSaved());
      setHistory(emptyHistory);
      setError('');
      autosave.reset();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : `Unable to reload this ${kind}.`,
      );
    } finally {
      setReloading(false);
    }
  }

  const selection = selectedIds.filter((id) =>
    document.nodes.some((node) => node.id === id && node.parentId !== null),
  );

  function select(id: string, additive = false) {
    if (
      document.nodes.some((node) => node.id === id && node.parentId === null)
    ) {
      if (!additive) {
        onSelection([]);
      }

      return;
    }

    if (additive) {
      onSelection(
        selection.includes(id)
          ? selection.filter((item) => item !== id)
          : [
              ...selection.filter(
                (item) =>
                  item !==
                  document.nodes.find((node) => node.parentId === null)!.id,
              ),
              id,
            ],
      );
    } else {
      onSelect(id);
    }
  }

  function action(action: SelectionAction) {
    if (disabled || preview) {
      return;
    }

    const roots = selectionRoots(document, selection);

    if (action === 'group' || action === 'ungroup') {
      const surface = surfaceRef.current;

      if (surface) {
        const result =
          action === 'group'
            ? groupLayers(document, selection, measureLayers(surface))
            : ungroupLayers(document, selection, measureLayers(surface));

        if (update(result.document)) {
          selectAdded(result.ids);
        }
      }

      return;
    }

    if (isShapeAction(action)) {
      const surface = surfaceRef.current;

      if (surface) {
        const result = combineLayers(
          document,
          selection,
          shapeOperationOf(action),
          measureLayers(surface),
        );

        if (update(result.document)) {
          selectAdded(result.ids);
        }
      }

      return;
    }

    if (isArrangeAction(action)) {
      const surface = surfaceRef.current;

      if (surface) {
        update(
          arrangeLayers(document, selection, action, measureLayers(surface)),
        );
      }

      return;
    }

    if (action === 'clear') {
      onSelection([]);

      return;
    }

    if (action === 'all') {
      const root = document.nodes.find((node) => node.parentId === null)!;

      // Like Figma, everything on the page, not the elements inside them.
      onSelection(
        document.nodes
          .filter((node) => node.parentId === root.id)
          .map((node) => node.id),
      );

      return;
    }

    if (!roots.length) {
      return;
    }

    if (action === 'duplicate') {
      const result = duplicateSelection(document, selection);

      if (update(result.document)) {
        selectAdded(result.ids);
      }

      return;
    }

    if (action === 'delete') {
      remove(roots.map((node) => node.id));

      return;
    }

    const ids = new Set(roots.map((node) => node.id));
    const others = document.nodes.filter((node) => !ids.has(node.id));
    update({
      ...document,
      nodes:
        action === 'front'
          ? [...others, ...roots]
          : [
              others.find((node) => node.parentId === null)!,
              ...roots,
              ...others.filter((node) => node.parentId !== null),
            ],
    });
  }

  /**
   * Deletes elements from every size class. Editing another class asks first
   * when they still show elsewhere, and offers to hide them here instead.
   */
  function remove(ids: string[], confirmed = false) {
    if (
      !confirmed &&
      sizes.previewing &&
      source.nodes.some(
        (node) =>
          ids.includes(node.id) &&
          shownElsewhere(node, sizes.size, sizes.base).length > 0,
      )
    ) {
      setPendingDelete(ids);

      return;
    }

    // Inside a copy, they leave its component.
    if (
      open &&
      !ids.some((id) => source.nodes.some((node) => node.id === id))
    ) {
      let next = open.document;

      for (const id of ids) {
        next = removeElement(next, id);
      }

      if (update(next)) {
        onSelection([open.copy.id]);
      }

      return;
    }

    let next = source;

    for (const id of ids) {
      next = removeElement(next, id);
    }

    if (commit(next)) {
      onSelection([]);
    }
  }

  /** Hides elements in this size class only, instead of deleting them. */
  function hideHere(ids: string[]) {
    let next = source;

    for (const id of ids) {
      next = setHidden(next, id, true, sizes.size, sizes.base);
    }

    commit(next);
  }

  function shortcut(actionName: SelectionAction) {
    if (
      !window.document.querySelector(
        '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]',
      )
    ) {
      action(actionName);
    }
  }

  // Matches the Save button, which is disabled with nothing to save.
  const unsaved = dirty || copyDesign.dirty;
  const canSave = !disabled && unsaved;

  async function saveNow() {
    // What was changed inside a copy saves first, as the page names it.
    if (!(await copyDesign.flush()) || !(dirty || autosaves)) {
      return;
    }

    if (autosaves) {
      void autosave.flush();
    } else {
      void form.handleSubmit();
    }
  }

  useHotkey(
    studioKeys.save,
    () => {
      if (canSave && !hasOpenDialog()) {
        void saveNow();
      }
    },
    { ignoreInputs: false, preventDefault: true },
  );

  const historyOptions = {
    enabled: !preview && !disabled,
    ignoreInputs: true,
    preventDefault: true,
  };

  useHotkey(studioKeys.undo, () => travel('undo'), historyOptions);
  useHotkey(studioKeys.redo, () => travel('redo'), historyOptions);
  useHotkey('Mod+Y', () => travel('redo'), historyOptions);
  useHotkey('Delete', () => shortcut('delete'), {
    enabled: !preview,
    ignoreInputs: true,
  });
  useHotkey('Backspace', () => shortcut('delete'), {
    enabled: !preview,
    ignoreInputs: true,
  });
  useHotkey(studioKeys.selectAll, () => shortcut('all'), {
    enabled: !preview,
    ignoreInputs: true,
    preventDefault: true,
  });
  useHotkey('Mod+D', () => shortcut('duplicate'), {
    enabled: !preview,
    ignoreInputs: true,
  });
  useHotkey('Mod+G', () => shortcut('group'), {
    enabled: !preview,
    ignoreInputs: true,
    preventDefault: true,
  });
  useHotkey('Mod+Shift+G', () => shortcut('ungroup'), {
    enabled: !preview,
    ignoreInputs: true,
    preventDefault: true,
  });

  const arrangeOptions = {
    enabled: !preview,
    ignoreInputs: true,
    preventDefault: true,
  };

  /**
   * Moves the selected element one place along its stack. Only keys pressed
   * on the canvas count, so arrow keys keep working in inspector controls.
   */
  function reorderByKey(
    event: KeyboardEvent,
    axis: 'vertical' | 'horizontal',
    step: -1 | 1,
  ) {
    const target = event.target;
    const onCanvas =
      target === window.document.body ||
      (target instanceof HTMLElement &&
        target.closest('[data-page-surface]') !== null);

    if (!onCanvas || hasOpenDialog() || selection.length > 1) {
      return;
    }

    const next = moveInFlow(document, selected.id, axis, step);

    if (next !== document) {
      event.preventDefault();
      update(next);
    }
  }

  const reorderOptions = { enabled: !preview && !disabled, ignoreInputs: true };

  useHotkey(
    'ArrowUp',
    (event) => reorderByKey(event, 'vertical', -1),
    reorderOptions,
  );
  useHotkey(
    'ArrowDown',
    (event) => reorderByKey(event, 'vertical', 1),
    reorderOptions,
  );
  useHotkey(
    'ArrowLeft',
    (event) => reorderByKey(event, 'horizontal', -1),
    reorderOptions,
  );
  useHotkey(
    'ArrowRight',
    (event) => reorderByKey(event, 'horizontal', 1),
    reorderOptions,
  );

  useHotkey(studioKeys.alignLeft, () => shortcut('align-left'), arrangeOptions);
  useHotkey(
    studioKeys.alignCenter,
    () => shortcut('align-center'),
    arrangeOptions,
  );
  useHotkey(
    studioKeys.alignRight,
    () => shortcut('align-right'),
    arrangeOptions,
  );
  useHotkey(studioKeys.alignTop, () => shortcut('align-top'), arrangeOptions);
  useHotkey(
    studioKeys.alignMiddle,
    () => shortcut('align-middle'),
    arrangeOptions,
  );
  useHotkey(
    studioKeys.alignBottom,
    () => shortcut('align-bottom'),
    arrangeOptions,
  );
  useHotkey(
    studioKeys.distributeHorizontal,
    () => shortcut('distribute-horizontal'),
    arrangeOptions,
  );
  useHotkey(
    studioKeys.distributeVertical,
    () => shortcut('distribute-vertical'),
    arrangeOptions,
  );

  const arrangeable = arrangeableCount(document, selection);

  // The same page publishing serves at the site's root.
  const isHome =
    initialPage.id ===
    homePageId(pages ?? [{ id: initialPage.partId }], initialPage.partId);
  const itemCollection = collections.find(({ id }) => id === source.itemsOf);
  const role = initialPage.document.role ?? 'page';
  const pageDetails =
    kind === 'component' ? (
      <ComponentDetails />
    ) : (
      <section aria-label='Page details' className='space-y-3 p-4'>
        <h3 className='text-xs font-semibold'>Search and sharing</h3>
        {isHome || role !== 'page' ? (
          <p className='text-xs text-muted-foreground'>
            {role === 'notFound'
              ? 'Shown for addresses your site does not have.'
              : role === 'error'
                ? 'Shown when a page of your site fails to load.'
                : "The home page is published at your site's address."}
          </p>
        ) : (
          <ItemPageControls
            itemsOf={source.itemsOf}
            onChange={(itemsOf) => {
              // Choosing a collection saves a variable first.
              const { document: latest, commit: commitLatest } =
                latestSource.current;
              const { itemsOf: _, ...rest } = latest;
              commitLatest(itemsOf ? { ...rest, itemsOf } : rest);
            }}
          />
        )}
        {!isHome && role === 'page' && (
          <form.Field name='slug'>
            {(field) => (
              <Field className='gap-1'>
                <FieldLabel htmlFor={`${formId}-slug`} className='text-xs'>
                  Page URL
                </FieldLabel>
                <div className='flex items-center gap-1 text-sm'>
                  <span className='text-muted-foreground'>/</span>
                  <Input
                    form={formId}
                    id={`${formId}-slug`}
                    value={field.state.value}
                    placeholder={
                      initialPage.slug ??
                      slugFromName(itemCollection?.slug ?? values.name)
                    }
                    onChange={(event) => field.handleChange(event.target.value)}
                    onBlur={() => {
                      const address = pageAddress.safeParse(field.state.value);

                      // Shows it as it is saved, without slashes around it.
                      if (address.success) {
                        field.handleChange(address.data);
                      }

                      field.handleBlur();
                    }}
                  />
                  {source.itemsOf && (
                    <span className='shrink-0 text-muted-foreground'>
                      /item
                    </span>
                  )}
                </div>
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>
        )}
        <form.Field name='title'>
          {(field) => (
            <Field className='gap-1'>
              <FieldLabel htmlFor={`${formId}-title`} className='text-xs'>
                Search title
              </FieldLabel>
              <Input
                form={formId}
                id={`${formId}-title`}
                value={field.state.value}
                maxLength={100}
                placeholder={values.name}
                onChange={(event) => field.handleChange(event.target.value)}
                onBlur={field.handleBlur}
              />
              <FieldError errors={field.state.meta.errors} />
            </Field>
          )}
        </form.Field>
        <form.Field name='description'>
          {(field) => (
            <Field className='gap-1'>
              <FieldLabel htmlFor={`${formId}-description`} className='text-xs'>
                Search description
              </FieldLabel>
              <Textarea
                form={formId}
                id={`${formId}-description`}
                value={field.state.value}
                maxLength={300}
                rows={3}
                placeholder='Uses the project description'
                onChange={(event) => field.handleChange(event.target.value)}
                onBlur={field.handleBlur}
              />
              <FieldError errors={field.state.meta.errors} />
            </Field>
          )}
        </form.Field>
        <p className='text-xs text-muted-foreground'>
          Published with the next save and publish.
        </p>
      </section>
    );

  const visibility: ElementVisibility =
    designedState || open
      ? {
          hidden: !!selected.hidden,
          label: `${selected.hidden ? 'Show' : 'Hide'} ${
            designedState && !open ? `in ${designedState.name}` : 'element'
          }`,
          sizeClass: sizes.previewing,
          // In a state, visibility is one of the state's overrides, and in a
          // copy it is the component's.
          onToggle: () =>
            update({
              ...document,
              nodes: document.nodes.map((node) =>
                node.id === selected.id
                  ? { ...node, hidden: !selected.hidden }
                  : node,
              ),
            }),
        }
      : {
          hidden: !!selected.hidden,
          label: `${selected.hidden ? 'Show' : 'Hide'} ${
            sizes.previewing ? `on ${sizeLabel}` : 'element'
          }`,
          sizeClass: sizes.previewing,
          onToggle: () =>
            commit(
              setHidden(
                source,
                selected.id,
                !selected.hidden,
                sizes.size,
                sizes.base,
              ),
            ),
        };
  const sourceSelected = source.nodes.find((node) => node.id === selected.id);
  const from = cascadesFrom(sizes.size, sizes.base);
  const inspectorSizeClass: InspectorSizeClass | undefined =
    sizes.previewing && from && sourceSelected
      ? {
          label: sizeLabel,
          from: sizeClassLabels[from],
          base: sizeClassLabels[sizes.base],
          overridden: overriddenGroups(sourceSelected, sizes.size),
          adapted: adaptedGroups(
            source,
            selected.id,
            sizes.size,
            sizes.base,
            sizes.theme,
          ),
          onReset: (group) =>
            commit(resetOverride(source, selected.id, sizes.size, group)),
          onKeep: (group) =>
            commit(keepOwnValues(source, selected.id, sizes.size, group)),
        }
      : undefined;

  /**
   * The selected element as its page, or the component of the copy that is
   * open, saves it, for changes to every size class and state at once.
   */
  function savedElement(): SavedElement {
    const inside = open?.component.design.nodes.find(
      (node) =>
        copyElementId(open.copy, open.component.design, node.id) ===
        selected.id,
    );
    const saved =
      open && inside
        ? {
            document: open.component.design,
            node: inside,
            commit: copyDesign.commit,
          }
        : { document: source, node: sourceSelected ?? selected, commit };

    return {
      document: saved.document,
      node: saved.node,
      onChange: (changed) =>
        saved.commit({
          ...saved.document,
          nodes: saved.document.nodes.map((node) =>
            node.id === changed.id ? changed : node,
          ),
        }),
    };
  }

  const controls = {
    node: selected,
    document,
    savedElement: savedElement(),
    disabled,
    pageDetails,
    arrangeable,
    onAction: action,
    onPageChange: (next) => update(next),
    onListQueryChange: queueListQuery,
    onChange: (node) => update(resizeCombinedShape(document, node)),
    onLayoutDirection: (direction) =>
      update(
        changeLayoutDirection(
          document,
          selected.id,
          direction,
          surfaceRef.current ? measureLayers(surfaceRef.current) : {},
        ),
      ),
    onStretch: (stretch) =>
      update(
        stretchChildren(
          document,
          selected.id,
          stretch,
          surfaceRef.current ? measureLayers(surfaceRef.current) : {},
        ),
      ),
    onMove: (direction) => update(moveElement(document, selected, direction)),
    onRemove: () => remove([selected.id]),
    visibility,
    adapt: {
      on: source.adapt !== false,
      onChange: (on: boolean) => {
        const { adapt: _adapt, ...rest } = source;
        commit(on ? rest : { ...rest, adapt: false });
      },
    },
  } satisfies ComponentProps<typeof ElementInspector>;

  const collapse = (
    <Button
      type='button'
      variant='ghost'
      size='icon-xs'
      aria-label='Collapse inspector'
      title='Collapse inspector'
      className='cursor-pointer'
      onClick={toggleInspector}
    >
      {/* Under the canvas on tablets, it drops down out of view. */}
      <PanelBottomClose className='pane-wide:hidden' />
      <PanelRight className='pane-narrow:hidden' />
    </Button>
  );

  const designContext =
    kind === 'component'
      ? {
          props: values.props,
          setProps: (props: typeof values.props) => {
            record('page', { page: pageVersion() });
            form.setFieldValue('props', props);
          },
        }
      : null;
  const pageSource = {
    document: source,
    commit,
    latest: () => latestSource.current,
  };
  const propsEditor = showProps ? (
    selectedComponent && activeCopy ? (
      <CopyPropsEditor
        key={activeCopy.id}
        copy={activeCopy}
        onClose={closeProps}
        onSelect={(id) => onSelection([id])}
      />
    ) : (
      <PropsEditor
        node={selected}
        onClose={closeProps}
        componentName={values.name}
        onPlaced={(id) => onSelection([id])}
      />
    )
  ) : null;
  const inspectorOpen = visibleInspector === 'open';

  // The inspector column, or its tab when a query shares the stacked area.
  const inspectorColumn = (
    <Sidebar
      side='right'
      collapsible='none'
      className='min-h-0 w-full bg-card pane-wide:absolute pane-wide:inset-y-0 pane-wide:right-0 pane-wide:h-full pane-wide:w-68'
    >
      {selection.length > 1 ? (
        <SelectionInspector
          count={selection.length}
          arrangeable={arrangeable}
          combinable={canCombine(document, selection)}
          disabled={disabled}
          onAction={action}
        >
          {collapse}
        </SelectionInspector>
      ) : (
        <ElementInspector {...controls} className='h-full'>
          {collapse}
        </ElementInspector>
      )}
    </Sidebar>
  );

  const nameField = (
    <form.Field name='name'>
      {(field) => (
        <Field className='min-w-0 max-w-48 gap-0'>
          <FieldLabel htmlFor='page-name' className='sr-only'>
            Page name
          </FieldLabel>
          <Input
            form={formId}
            id='page-name'
            disabled={disabled}
            value={field.state.value}
            maxLength={100}
            className='h-8 min-w-0 border-transparent bg-transparent px-2 text-sm font-medium shadow-none hover:bg-muted/60 focus-visible:bg-background'
            onChange={(event) => field.handleChange(event.target.value)}
            onBlur={field.handleBlur}
          />
          <FieldError errors={field.state.meta.errors} />
        </Field>
      )}
    </form.Field>
  );
  const pageNameControl =
    kind === 'component' ? (
      <div className='flex min-w-0 items-center gap-1'>
        <Button variant='ghost' size='sm' className='h-8 gap-1 px-2' asChild>
          <Link
            to='.'
            search={(previous) => ({ ...previous, component: undefined })}
          >
            <ArrowLeft />
            Page
          </Link>
        </Button>
        <ComponentIcon
          aria-hidden='true'
          className='size-4 shrink-0 text-muted-foreground'
        />
        {nameField}
      </div>
    ) : (
      <PageSwitcher
        partId={initialPage.partId}
        pageId={initialPage.id}
        onSelect={(id) => onFocusPage(id)}
      >
        {nameField}
      </PageSwitcher>
    );

  return (
    <>
      <CanvasDragPreview />
      <form
        id={formId}
        aria-label='Page editor'
        data-editor-page={initialPage.id}
        className='flex h-full min-h-0 flex-col'
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();

          // A query's own buttons sit inside this form but never save the page.
          if (
            event.nativeEvent instanceof SubmitEvent &&
            event.nativeEvent.submitter?.closest('[data-query-workbench]')
          ) {
            return;
          }

          void saveNow();
        }}
      >
        <StudioHeaderSlot name='heading'>
          <>
            {pageNameControl}
            {/* Beside the page name: which state the canvas shows. */}
            {!preview && <StateSwitcher document={source} />}
          </>
        </StudioHeaderSlot>
        {!preview && (
          <StudioHeaderSlot name='layers'>
            <>
              <EditorLayers
                document={document}
                selectedIds={selection}
                onSelect={select}
                onAction={action}
                onChange={(node) =>
                  update({
                    ...document,
                    nodes: document.nodes.map((item) =>
                      item.id === node.id ? node : item,
                    ),
                  })
                }
                onReorder={(id, target, placement) => {
                  const surface = surfaceRef.current;

                  if (surface) {
                    update(
                      reorderLayer(
                        document,
                        id,
                        target,
                        placement,
                        measureLayers(surface),
                      ),
                    );
                  }
                }}
              />
              <EditorVariables />
            </>
          </StudioHeaderSlot>
        )}
        <StudioHeaderSlot name='save'>
          <>
            {!preview && (
              <div className='flex items-center'>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <ToolButton
                      size='icon-sm'
                      aria-label='Undo'
                      disabled={disabled || history.past.length === 0}
                      onClick={() => travel('undo')}
                    >
                      <Undo2 />
                    </ToolButton>
                  </TooltipTrigger>
                  <TooltipContent className='flex items-center gap-2'>
                    Undo
                    <Shortcut hotkey={studioKeys.undo} />
                  </TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <ToolButton
                      size='icon-sm'
                      aria-label='Redo'
                      disabled={disabled || history.future.length === 0}
                      onClick={() => travel('redo')}
                    >
                      <Redo2 />
                    </ToolButton>
                  </TooltipTrigger>
                  <TooltipContent className='flex items-center gap-2'>
                    Redo
                    <Shortcut hotkey={studioKeys.redo} />
                  </TooltipContent>
                </Tooltip>
              </div>
            )}
            {autosaves ? (
              <AutosaveStatus
                pending={unsaved || autosave.saving}
                failure={autosave.failure}
                onRetry={() => void autosave.flush()}
              />
            ) : (
              <>
                {/* Announced to screen readers; the button shows the state. */}
                <span role='status' className='sr-only'>
                  {submitting
                    ? 'Saving…'
                    : unsaved
                      ? 'Unsaved changes'
                      : 'Saved'}
                </span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      form={formId}
                      type='submit'
                      size='icon-sm'
                      aria-label={
                        kind === 'component' ? 'Save component' : 'Save page'
                      }
                      disabled={!canSave}
                      className='cursor-pointer'
                    >
                      <Save />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent className='flex items-center gap-2'>
                    {submitting ? 'Saving…' : unsaved ? 'Save' : 'Saved'}
                    <Shortcut hotkey={studioKeys.save} />
                  </TooltipContent>
                </Tooltip>
              </>
            )}
          </>
        </StudioHeaderSlot>
        {conversion.length > 0 && (
          <Alert
            aria-label='Page format update'
            className='shrink-0 rounded-none'
          >
            <AlertDescription className='flex flex-wrap items-center gap-2'>
              <span>
                This page was updated to the new page format.{' '}
                {conversion.join(' ')} Saving keeps these changes.
              </span>
              <Button
                type='button'
                variant='outline'
                size='sm'
                className='cursor-pointer'
                onClick={() => setConversion([])}
              >
                Dismiss
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {sizes.previewing && !preview && (
          <Alert aria-label='Size class' className='shrink-0 rounded-none'>
            <AlertDescription className='flex flex-wrap items-center gap-2'>
              <span>
                Editing the {sizeLabel} layout. Changes here apply to{' '}
                {sizeLabel.toLowerCase()} sizes only; adding or deleting
                elements changes every size.
              </span>
              <Button variant='outline' size='sm' asChild>
                <Link
                  to='.'
                  search={(previous) => ({ ...previous, size: undefined })}
                >
                  Back to {sizeClassLabels[sizes.base]}
                </Link>
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {problem && (
          <Alert variant='destructive' className='shrink-0 rounded-none'>
            <AlertDescription>
              {problem} <span>Reloading replaces your unsaved changes.</span>
              <Button
                type='button'
                variant='outline'
                size='sm'
                disabled={disabled || autosave.saving}
                className='cursor-pointer'
                onClick={() => void reload()}
              >
                Reload saved page
              </Button>
            </AlertDescription>
          </Alert>
        )}
        <SizeClassCanvasTheme
          size={sizes.size}
          adapting={adapts(source, sizes.size, sizes.base)}
        >
          <InspectorSizeClassProvider value={inspectorSizeClass}>
            <ComponentDesignContext value={designContext}>
              <CopyDesignContext value={copyDesign}>
                <TokenViewContext
                  value={{ chosen: tokenViews, setChosen: setTokenViews }}
                >
                  <HoverDesignContext value={{ hovered, setHovered }}>
                    <SidebarProvider
                      ref={setLayout}
                      keyboardShortcut={false}
                      open={inspectorOpen}
                      // Phones and tablets stack the inspector under the canvas; wide
                      // screens animate it in as a side column.
                      className={cn(
                        'grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] overflow-hidden pane-wide:grid-cols-[minmax(0,1fr)_var(--inspector-width)] pane-wide:transition-[grid-template-columns] pane-wide:duration-150 pane-wide:ease-out motion-reduce:transition-none',
                        inspectorOpen &&
                          !preview &&
                          'pane-narrow:grid-rows-[minmax(0,1fr)_minmax(0,1fr)]',
                      )}
                      style={
                        {
                          '--inspector-width':
                            inspectorOpen && !preview ? '17rem' : '0rem',
                        } as CSSProperties
                      }
                    >
                      {/* States and loaders change the saved page directly. */}
                      <PageSourceContext value={pageSource}>
                        <VariableQueryWorkbench docked={!tabbed}>
                          <CanvasBoundary
                            document={document}
                            scope={formId}
                            onChangeDocument={(next) => update(next)}
                          >
                            <EditorViews
                              partId={initialPage.partId}
                              pageId={initialPage.id}
                              mode={canvasMode}
                              zoom={zoom}
                              previewSize={
                                preview && kind === 'page'
                                  ? sizes.size
                                  : undefined
                              }
                              onFocusPage={onFocusPage}
                              onMode={onCanvasMode}
                              onZoom={onZoom}
                              tool={tool}
                            >
                              <PageCanvas
                                document={document}
                                openCopy={open?.copy}
                                elementPanel={elementPanel}
                                onElementPanel={setElementPanel}
                                propsEditor={
                                  kind === 'component' || selectedComponent
                                    ? (propsEditor ?? <></>)
                                    : undefined
                                }
                                contextMenu={canvasMode !== 'overview'}
                                scope={formId}
                                surfaceRef={surfaceRef}
                                selectedId={selected.id}
                                selectedIds={selection}
                                onSelection={onSelection}
                                onAction={action}
                                onChangeDocument={(next) => update(next)}
                                preview={preview || disabled}
                                tool={tool}
                                onCreate={add}
                                onDropImages={
                                  document.nodes.length < 100
                                    ? (drop, images) =>
                                        void dropImages(drop, images)
                                    : undefined
                                }
                                onDropVariable={dropVariable}
                                onDropCollection={
                                  kind === 'component'
                                    ? undefined
                                    : (drop, id) => {
                                        const collection = collections.find(
                                          (item) => item.id === id,
                                        );

                                        if (collection) {
                                          void placeCollection(
                                            collection,
                                            drop,
                                          );
                                        }
                                      }
                                }
                                onChange={(node) => controls.onChange(node)}
                                onSelect={disabled ? () => undefined : select}
                                onFollow={(pageId) =>
                                  void tabs.navigate(
                                    router.buildLocation({
                                      to: '/projects/$projectId/apps/$partId/pages/$pageId',
                                      params: {
                                        projectId: initialPage.applicationId,
                                        partId: initialPage.partId,
                                        pageId,
                                      },
                                      // The link opens in this pane, so a split stays.
                                      search: (previous) => ({
                                        ...splitSearch.parse(previous),
                                        view: 'preview',
                                      }),
                                    }).href,
                                  )
                                }
                              />
                            </EditorViews>
                            <EditorToolbar
                              onImage={placeImage}
                              onIcon={placeIcon}
                              onComponent={placeComponent}
                              onCollection={
                                kind === 'component'
                                  ? undefined
                                  : (collection) =>
                                      void placeCollection(collection)
                              }
                              disabled={disabled}
                              full={document.nodes.length >= maximumPageNodes}
                              preview={previewView}
                              tool={tool}
                              onTool={setTool}
                              onPreview={onPreview}
                              onInspector={toggleInspector}
                            />
                            {!preview && !inspectorOpen && (
                              <InspectorWidget
                                {...controls}
                                selectionCount={selection.length}
                                combinable={canCombine(document, selection)}
                                onAction={action}
                                open={visibleInspector === 'floating'}
                                onOpenChange={onQuickInspector}
                                onExpand={toggleInspector}
                              />
                            )}
                          </CanvasBoundary>
                        </VariableQueryWorkbench>
                      </PageSourceContext>
                      <div
                        aria-hidden={!inspectorOpen || preview}
                        inert={!inspectorOpen || preview}
                        className={cn(
                          'relative min-h-0 overflow-hidden transition-opacity duration-150 motion-reduce:transition-none',
                          (!inspectorOpen || preview) &&
                            'opacity-0 pane-narrow:hidden',
                        )}
                      >
                        {tabbed ? (
                          <Tabs
                            // Each opened query starts on its own tab.
                            key={`${dockedVariable}:${showProps ? 'props' : 'query'}`}
                            defaultValue={showProps ? 'inspector' : 'query'}
                            className='flex h-full min-h-0 flex-col gap-0 bg-card'
                          >
                            <TabsList className='m-2 shrink-0 self-start'>
                              <TabsTrigger value='query'>Query</TabsTrigger>
                              <TabsTrigger value='inspector'>
                                Inspector
                              </TabsTrigger>
                            </TabsList>
                            <TabsContent
                              value='query'
                              className='min-h-0 flex-1'
                            >
                              <QueryWorkbenchSection tabbed>
                                <VariableQueryView />
                              </QueryWorkbenchSection>
                            </TabsContent>
                            <TabsContent
                              value='inspector'
                              className='min-h-0 flex-1'
                            >
                              {inspectorColumn}
                            </TabsContent>
                          </Tabs>
                        ) : (
                          inspectorColumn
                        )}
                      </div>
                    </SidebarProvider>
                  </HoverDesignContext>
                </TokenViewContext>
              </CopyDesignContext>
            </ComponentDesignContext>
          </InspectorSizeClassProvider>
        </SizeClassCanvasTheme>
      </form>
      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingDelete(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete from every size?</AlertDialogTitle>
            <AlertDialogDescription>
              Every size shares the same elements, so deleting removes this from
              the other layouts too. Hide it on {sizeLabel} to keep it there.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className='cursor-pointer'>
              Cancel
            </AlertDialogCancel>
            <Button
              type='button'
              variant='outline'
              className='cursor-pointer'
              onClick={() => {
                hideHere(pendingDelete ?? []);
                setPendingDelete(null);
              }}
            >
              Hide on {sizeLabel}
            </Button>
            <AlertDialogAction
              variant='destructive'
              className='cursor-pointer'
              onClick={() => {
                remove(pendingDelete ?? [], true);
                setPendingDelete(null);
              }}
            >
              Delete everywhere
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog
        open={blocker.status === 'blocked'}
        onOpenChange={(open) => {
          if (!open) {
            blocker.reset?.();
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved page changes?</AlertDialogTitle>
            <AlertDialogDescription>
              Your saved page will stay unchanged. Discard this draft to
              continue, or stay and save it first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              className='cursor-pointer'
              onClick={() => blocker.reset?.()}
            >
              Stay
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={disabled}
              className='cursor-pointer'
              onClick={() => {
                setInitialValues(baseline);
                form.reset(baseline);
                tabs.setDraft(draftKey, undefined);
                blocker.proceed?.();
              }}
            >
              Discard and continue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
