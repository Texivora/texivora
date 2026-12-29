import type { AnyFormApi } from '@tanstack/react-form';
import { useStore } from '@tanstack/react-store';
import { useEffect } from 'react';

const unsavedForms = new Set<AnyFormApi>();

/** Whether a form on the page has changes that a refresh would lose. */
export function hasUnsavedForms() {
  return unsavedForms.size > 0;
}

/** Has Studio ask before a refresh while `form` has changes. */
export function useUnsavedForm(form: AnyFormApi) {
  const isUnsaved = useStore(
    form.store,
    ({ isDefaultValue }) => !isDefaultValue,
  );

  useEffect(() => {
    if (!isUnsaved) {
      return;
    }

    unsavedForms.add(form);

    return () => {
      unsavedForms.delete(form);
    };
  }, [form, isUnsaved]);
}
