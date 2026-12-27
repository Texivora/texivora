import {
  componentProp,
  currentPageDocument,
  pageAddress,
  pageDescription,
  pageDocument,
  pageName,
  pageTitle,
} from '@texivora/kernel';
import { z } from 'zod';
import type { EditorPage } from '../../../-utils/components';
import { pageFormValues } from '../../../-utils/pages';

/** What the editor edits: a page, or a component's main design. */
export type EditedKind = 'page' | 'component';

export const editorSchema = z.object({
  name: pageName,
  document: currentPageDocument,
  slug: pageAddress.or(z.literal('')),
  title: pageTitle,
  description: pageDescription,
  /** A component's props, edited with its main design. */
  props: z.array(componentProp),
});

export type EditorValues = z.infer<typeof editorSchema>;

/** What is saved: the values the server has, and their revision. */
export type SavedPage = {
  baseline: EditorValues;
  revision: number;
  /**
   * The edited values that count as saved. Saving may tidy what was typed,
   * such as a trailing space, which the form keeps while it is edited.
   */
  submitted: string;
};

/** Form values for what the editor edits, with a component's props. */
export function editorValues(page: EditorPage): EditorValues {
  return {
    ...pageFormValues(page),
    props: page.props ?? [],
  };
}

/**
 * Form values with their page read as the current version, since a tab's
 * draft can hold a page from before the format last changed.
 */
export function currentValues<T extends { document: unknown }>(values: T): T {
  const parsed = pageDocument.safeParse(values.document);

  return parsed.success ? { ...values, document: parsed.data } : values;
}

export function savedPage(
  baseline: EditorValues,
  revision: number,
  submitted = baseline,
): SavedPage {
  return { baseline, revision, submitted: JSON.stringify(submitted) };
}

export function isUnsaved(values: EditorValues, saved: SavedPage) {
  const current = JSON.stringify(values);

  return (
    current !== saved.submitted && current !== JSON.stringify(saved.baseline)
  );
}
