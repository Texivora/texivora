import { useSyncExternalStore } from 'react';

const storageKey = 'texivora:project-sidebar';
const listeners = new Set<() => void>();
// Used when session storage is unavailable, so the choice lasts until reload.
let memoryVisible = true;

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

function readVisible() {
  try {
    const stored = window.sessionStorage.getItem(storageKey);

    return stored === null ? memoryVisible : stored !== 'hidden';
  } catch {
    return memoryVisible;
  }
}

/**
 * Whether the project sidebar is showing. It stays as the person last left it,
 * across pages, projects and reloads in this browser tab, until they toggle it.
 */
export function useProjectSidebar() {
  return useSyncExternalStore(subscribe, readVisible, () => true);
}

export function setProjectSidebar(visible: boolean) {
  memoryVisible = visible;

  try {
    window.sessionStorage.setItem(storageKey, visible ? 'visible' : 'hidden');
  } catch {
    // Storage is blocked; memoryVisible keeps the choice for this page load.
  }

  for (const listener of listeners) {
    listener();
  }
}
