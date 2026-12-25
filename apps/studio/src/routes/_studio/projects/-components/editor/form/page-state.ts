import { useForm, useStore } from '@tanstack/react-form';
import type { ComponentProp, PageDocument } from '@texivora/kernel';
import { useRef, useState } from 'react';
import { useStudioTabs } from '../../../../-components/tabs/state';
import type { EditorPage } from '../../../-utils/components';
import { InvalidEditError } from '../autosave';
import { useAfterSave } from './after-save';
import type { PageStorage } from './storage';
import {
  currentValues,
  type EditedKind,
  type EditorValues,
  editorSchema,
  editorValues,
  isUnsaved,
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
      draft?.revision ?? initialPage.revision,
    ),
  );
  // Saves can follow one another before a render shows the first.
  const latestSaved = useRef(saved);
  const [initialValues, setInitialValues] = useState(() =>
    currentValues({ ...editorValues(initialPage), ...draft?.values }),
  );
  const [error, setError] = useState('');
  const [reloading, setReloading] = useState(false);
  const form = useForm({
    defaultValues: initialValues,
    listeners: { onChange: ({ formApi }) => keepDraft(formApi.state.values) },
    validators: { onSubmit: editorSchema },
    onSubmit: async ({ value }) => {
      setError('');

      try {
        const { page, autoPublish } = await storage.persist(
          value,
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
  const values = useStore(form.store, (state) => state.values);
  const submitting = useStore(form.store, (state) => state.isSubmitting);

  /** Keeps unsaved values as the tab's draft. */
  function keepDraft(unsaved: EditorValues) {
    tabs.setDraft(key, {
      values: unsaved,
      baseline: latestSaved.current.baseline,
      revision: latestSaved.current.revision,
      selection: selectedIds,
    });
  }

  function markSaved(next: SavedPage) {
    latestSaved.current = next;
    setSaved(next);
  }

  function replace(next: EditorValues) {
    setInitialValues(next);
    form.reset(next);
    tabs.setDraft(key, undefined);
  }

  /** Shows a page as saved, in place of what was being edited. */
  function showSaved(page: EditorPage) {
    const next = editorValues(page);
    markSaved(savedPage(next, page.revision));
    replace(next);
  }

  /** Saves without touching the form, which may be edited meanwhile. */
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
    markSaved(savedPage(editorValues(page), page.revision, submitted));

    if (hasUnsaved()) {
      keepDraft(form.state.values);
    } else {
      tabs.setDraft(key, undefined);
    }
  }

  /** Whether values, or the ones being edited now, are not saved. */
  function hasUnsaved(edited: EditorValues = form.state.values) {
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
    form.setFieldValue('document', document);
    keepDraft({ ...form.state.values, document });
  }

  return {
    /** Names the page among open tabs' drafts and histories. */
    key,
    form,
    formId: `page-editor-${initialPage.id}`,
    /** The values as last rendered. */
    values,
    /** The values now. */
    valuesNow: () => form.state.values,
    error,
    setError,
    dirty: isUnsaved(values, saved),
    submitting,
    disabled: submitting || reloading,
    hasUnsaved,
    saveQuietly,
    reload,
    setDocument,
    setProps: (props: ComponentProp[]) => form.setFieldValue('props', props),
    /** Goes back to the page as last saved. */
    discard: () => replace(saved.baseline),
  };
}

export type PageState = ReturnType<typeof usePageState>;
