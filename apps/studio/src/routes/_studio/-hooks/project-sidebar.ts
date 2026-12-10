import { useSyncExternalStore } from 'react';

const storageKey = 'texivora:project-sidebar';
const listeners = new Set<() => void>();
// Used when session storage is unavailable, so the choice lasts until reload.
let memoryVisible: boolean | undefined;
// Only a toggle animates; restoring the state on load should not slide.
let toggled = false;

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

// Before any choice, phones start with the canvas and wider screens with both.
function initialVisible() {
  return memoryVisible ?? window.matchMedia('(min-width: 640px)').matches;
}

function readVisible() {
  try {
    const stored = window.sessionStorage.getItem(storageKey);

    return stored === null ? initialVisible() : stored !== 'hidden';
  } catch {
    return initialVisible();
  }
}

/**
 * Whether the project sidebar is showing. It stays as the person last left it,
 * across pages, projects and reloads in this browser tab, until they toggle it.
 */
export function useProjectSidebar() {
  return useSyncExternalStore(subscribe, readVisible, () => true);
}

/** Whether the sidebar should animate, which it does once someone toggles it. */
export function useProjectSidebarMotion() {
  return useSyncExternalStore(
    subscribe,
    () => toggled,
    () => false,
  );
}

export function setProjectSidebar(visible: boolean) {
  memoryVisible = visible;
  toggled = true;

  try {
    window.sessionStorage.setItem(storageKey, visible ? 'visible' : 'hidden');
  } catch {
    // Storage is blocked; memoryVisible keeps the choice for this page load.
  }

  for (const listener of listeners) {
    listener();
  }
}
