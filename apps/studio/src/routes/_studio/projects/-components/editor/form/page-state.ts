import { useForm } from '@tanstack/react-form';
import { createStore, useSelector } from '@tanstack/react-store';
import type { ComponentProp, PageDocument } from '@texivora/kernel';
import { useRef, useState } from 'react';
import { useStudioTabs } from '../../../../-components/tabs/state';
import type { EditorPage } from '../../../-utils/components';
import { InvalidEditError } from '../autosave';
import { useAfterSave } from './after-save';
import type { PageStorage } from './storage';
import {
  currentValues,
  detailsOf,
  detailsSchema,
  type EditedKind,
  type EditorValues,
  editorSchema,
  editorValues,
  isUnsaved,
  joinValues,
  type PageDesign,
  type SavedPage,
  savedPage,
} from './values';

/**
 * The page or component being edited: its values now and as last saved.
 * Unsaved values are drafts of this browser tab, so a reload keeps them.
 */
export function usePageState({
  initialPage,
  kind,
  storage,
  selectedIds,
}: {
  initialPage: EditorPage;
  kind: EditedKind;
  storage: PageStorage;
  selectedIds: string[];
}) {
  const tabs = useStudioTabs();
  const afterSave = useAfterSave(initialPage.applicationId, initialPage.partId);
  const key = `${initialPage.applicationId}/${initialPage.id}`;
  const draft = tabs.getDraft(key);
  // Drafts from before page details existed lack them.
  const [saved, setSaved] = useState(() =>
    savedPage(
      currentValues({ ...editorValues(initialPage), ...draft?.baseline }),
      draft ?? initialPage,
    ),
  );
  // Saves can follow one another before a render shows the first.
  const latestSaved = useRef(saved);
  const [initial] = useState(() =>
    currentValues({ ...editorValues(initialPage), ...draft?.values }),
  );
  const [initialDetails, setInitialDetails] = useState(() =>
    detailsOf(initial),
  );
  const [design] = useState(() =>
    createStore<PageDesign>({
      document: initial.document,
      props: initial.props,
    }),
  );
  const [error, setError] = useState('');
  const [reloading, setReloading] = useState(false);
  const form = useForm({
    defaultValues: initialDetails,
    listeners: { onChange: () => keepDraft() },
    validators: { onSubmit: detailsSchema },
    onSubmit: async () => {
      setError('');

      try {
        const { page, autoPublish } = await storage.persist(
          values.get(),
          latestSaved.current,
          false,
        );
        showSaved(page);

        if (kind === 'page') {
          await afterSave(autoPublish);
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
  // The details and the design together, as they are drafted and saved.
  const [values] = useState(() => {
    const details = createStore(() => form.store.get().values);

    return createStore(() => joinValues(details.get(), design.get()));
  });
  const source = useSelector(design, (state) => state.document);
  const dirty = useSelector(values, (edited) => isUnsaved(edited, saved));
  const submitting = useSelector(form.store, (state) => state.isSubmitting);

  /** Keeps unsaved values as the tab's draft. */
  function keepDraft() {
    tabs.setDraft(key, {
      values: values.get(),
      baseline: latestSaved.current.baseline,
      revision: latestSaved.current.revision,
      hiddenVersion: latestSaved.current.hiddenVersion,
      selection: selectedIds,
    });
  }

  function markSaved(next: SavedPage) {
    latestSaved.current = next;
    setSaved(next);
  }

  function replace(next: EditorValues) {
    const details = detailsOf(next);
    setInitialDetails(details);
    form.reset(details);
    design.setState(() => ({ document: next.document, props: next.props }));
    tabs.setDraft(key, undefined);
  }

  /** Shows a page as saved, in place of what was being edited. */
  function showSaved(page: EditorPage) {
    const next = editorValues(page);
    markSaved(savedPage(next, page));
    replace(next);
  }

  /** Saves without touching what is edited, which may change meanwhile. */
  async function saveQuietly(submitted: EditorValues) {
    const parsed = editorSchema.safeParse(submitted);

    if (!parsed.success) {
      throw new InvalidEditError(
        parsed.error.issues[0]?.message ?? 'This page is invalid.',
      );
    }

    const { page } = await storage.persist(
      parsed.data,
      latestSaved.current,
      true,
    );
    markSaved(savedPage(editorValues(page), page, submitted));

    if (hasUnsaved()) {
      keepDraft();
    } else {
      tabs.setDraft(key, undefined);
    }
  }

  /** Whether values, or the ones being edited now, are not saved. */
  function hasUnsaved(edited = values.get()) {
    return isUnsaved(edited, latestSaved.current);
  }

  /** Loads the saved page over the edits, then runs `onLoaded`. */
  async function reload(onLoaded: () => void) {
    setReloading(true);

    try {
      showSaved(await storage.load());
      setError('');
      onLoaded();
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

  /** Shows a version of the page and keeps it as the tab's draft. */
  function setDocument(document: PageDocument) {
    setError('');
    design.setState((current) => ({ ...current, document }));
    keepDraft();
  }

  function setProps(props: ComponentProp[]) {
    design.setState((current) => ({ ...current, props }));
    keepDraft();
  }

  return {
    /** Names the page among open tabs' drafts and histories. */
    key,
    form,
    formId: `page-editor-${initialPage.id}`,
    /** The page as saved, with every size class's overrides. */
    source,
    /** What is drawn: the page, and a component's props. */
    design,
    /** Everything edited, for reading or following without a render. */
    values,
    error,
    setError,
    dirty,
    submitting,
    disabled: submitting || reloading,
    hasUnsaved,
    saveQuietly,
    reload,
    setDocument,
    setProps,
    /** Goes back to the page as last saved. */
    discard: () => replace(saved.baseline),
  };
}

export type PageState = ReturnType<typeof usePageState>;
