import { useParams } from '@tanstack/react-router';
import { useSyncExternalStore } from 'react';
import {
  updateProjectSession,
  useProjectSession,
} from '../-utils/studio-session';

const listeners = new Set<() => void>();
// Only a toggle animates; restoring the state on load should not slide.
let toggled = false;

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

// Before any choice, phones start with the canvas and wider screens with both.
function initialVisible() {
  return (
    typeof window === 'undefined' ||
    window.matchMedia('(min-width: 640px)').matches
  );
}

/**
 * Whether the current project's sidebar is showing. Each project keeps it as
 * the person last left it, across pages and reloads in this browser tab.
 */
export function useProjectSidebar() {
  const { projectId } = useParams({ strict: false });

  return useProjectSession(projectId, 'sidebar') ?? initialVisible();
}

/** Whether the sidebar should animate, which it does once someone toggles it. */
export function useProjectSidebarMotion() {
  return useSyncExternalStore(
    subscribe,
    () => toggled,
    () => false,
  );
}

export function setProjectSidebar(projectId: string, visible: boolean) {
  toggled = true;
  updateProjectSession(projectId, (project) => ({
    ...project,
    sidebar: visible,
  }));

  for (const listener of listeners) {
    listener();
  }
}
