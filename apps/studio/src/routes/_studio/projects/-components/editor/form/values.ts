import {
  componentProp,
  currentPageDocument,
  pageAddress,
  pageDescription,
  pageDocument,
  pageName,
  pageTitle,
} from '@texivora/kernel';
import { dequal } from 'dequal';
import { z } from 'zod';
import type { EditorPage } from '../../../-utils/components';
import { pageFormValues } from '../../../-utils/pages';

/** What the editor edits: a page, or a component's main design. */
export type EditedKind = 'page' | 'component';

/** What the editor's form holds: the fields someone types in. */
export const detailsSchema = z.object({
  name: pageName,
  slug: pageAddress.or(z.literal('')),
  title: pageTitle,
  description: pageDescription,
});

export const editorSchema = detailsSchema.extend({
  document: currentPageDocument,
  /** A component's props, edited with its main design. */
  props: z.array(componentProp),
});

export type PageDetails = z.infer<typeof detailsSchema>;
export type EditorValues = z.infer<typeof editorSchema>;

/**
 * What is drawn rather than typed. It is kept outside the form, which would
 * tell every field, and the form devtools, about the whole page each time.
 */
export type PageDesign = Pick<EditorValues, 'document' | 'props'>;

/** What is saved: the values the server has, and their revision. */
export type SavedPage = {
  baseline: EditorValues;
  revision: number;
  /** Which elements it left out, as the server says it. */
  hiddenVersion?: string | undefined;
  /**
   * The edited values that count as saved. Saving may tidy what was typed,
   * such as a trailing space, which the form keeps while it is edited.
   */
  submitted: EditorValues;
};

export function detailsOf({
  name,
  slug,
  title,
  description,
}: EditorValues): PageDetails {
  return { name, slug, title, description };
}

export function joinValues(
  { name, slug, title, description }: PageDetails,
  { document, props }: PageDesign,
): EditorValues {
  // In the order of saved values, as drafts are compared as text.
  return { name, document, slug, title, description, props };
}

/** Editor values for what is edited, with a component's props. */
export function editorValues(page: EditorPage): EditorValues {
  return {
    ...pageFormValues(page),
    props: page.props ?? [],
  };
}

/**
 * Editor values with their page read as the current version, since a tab's
 * draft can hold a page from before the format last changed.
 */
export function currentValues<T extends { document: unknown }>(values: T): T {
  const parsed = pageDocument.safeParse(values.document);

  return parsed.success ? { ...values, document: parsed.data } : values;
}

export function savedPage(
  baseline: EditorValues,
  { revision, hiddenVersion }: Pick<SavedPage, 'revision' | 'hiddenVersion'>,
  submitted = baseline,
): SavedPage {
  return { baseline, revision, hiddenVersion, submitted };
}

// Pages are large and never changed in place, so each is written out once.
const written = new WeakMap<object, string>();

function writtenOut(value: object) {
  const known = written.get(value);

  if (known !== undefined) {
    return known;
  }

  const text = JSON.stringify(value);
  written.set(value, text);

  return text;
}

function isSame(one: EditorValues, other: EditorValues) {
  return (
    dequal(detailsOf(one), detailsOf(other)) &&
    writtenOut(one.document) === writtenOut(other.document) &&
    writtenOut(one.props) === writtenOut(other.props)
  );
}

export function isUnsaved(values: EditorValues, saved: SavedPage) {
  return !isSame(values, saved.submitted) && !isSame(values, saved.baseline);
}
