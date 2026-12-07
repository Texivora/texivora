import { useHydrated } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useNewVersion } from '../../-hooks/use-new-version';

const storageKey = 'studio-refreshed-for';

function canRefresh() {
  const fields = [...document.querySelectorAll('input')];

  // A disabled field means the form is loading or being sent.
  return fields.every(
    (field) =>
      !field.value &&
      !field.disabled &&
      !field.matches(':autofill') &&
      field !== document.activeElement,
  );
}

// Returns false when this tab already refreshed for the version, or cannot
// remember that it did, so it can never refresh in a loop.
function rememberRefresh(version: string) {
  try {
    if (sessionStorage.getItem(storageKey) === version) {
      return false;
    }

    sessionStorage.setItem(storageKey, version);

    return true;
  } catch {
    return false;
  }
}

export function SilentUpdate() {
  const { newVersion, checkedAt } = useNewVersion();
  const hydrated = useHydrated();

  // Every check tries again, because the form may have been in use before.
  useEffect(() => {
    if (
      hydrated &&
      checkedAt &&
      newVersion &&
      canRefresh() &&
      rememberRefresh(newVersion)
    ) {
      window.location.reload();
    }
  }, [newVersion, checkedAt, hydrated]);

  return null;
}
