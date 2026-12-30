import type { IconName } from '@texivora/base-ui-plugin';
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupHeader,
  SidebarGroupTrigger,
} from '@texivora/sidebar-ui-plugin';
import { createContext, type ReactNode, use } from 'react';
import {
  updateProjectSession,
  useProjectSession,
} from '../../-utils/studio-session';

export const ExplorerSearchContext = createContext('');
// Flyouts can explore a different project from the current route.
export const ExplorerProjectContext = createContext('');

export function useExplorerSearch() {
  return use(ExplorerSearchContext).trim().toLocaleLowerCase();
}

/**
 * A group of the project's sidebar. It stays as someone left it, and is open
 * while they search.
 */
export function ExplorerGroup({
  groupId,
  label,
  icon,
  defaultOpen = true,
  actions,
  children,
}: {
  groupId: string;
  label: string;
  icon?: IconName;
  defaultOpen?: boolean;
  /** Buttons beside its name. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const projectId = use(ExplorerProjectContext);
  const groups = useProjectSession(projectId, 'explorer');
  const query = useExplorerSearch();
  const isOpen = !!query || (groups?.[groupId] ?? defaultOpen);

  function toggle() {
    if (!query) {
      updateProjectSession(projectId, (previous) => ({
        ...previous,
        explorer: { ...previous.explorer, [groupId]: !isOpen },
      }));
    }
  }

  return (
    <SidebarGroup>
      <SidebarGroupHeader>
        <SidebarGroupTrigger
          label={label}
          {...(icon && { icon })}
          isOpen={isOpen}
          onToggle={toggle}
        />
        {actions}
      </SidebarGroupHeader>
      {isOpen && <SidebarGroupContent>{children}</SidebarGroupContent>}
    </SidebarGroup>
  );
}
