import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
} from 'react';
import {
  type Notification,
  useNotificationUpdates,
} from '../-utils/notifications';
import { useDraftAlerts } from './draft-alerts';
import { useSaveAlerts } from './save-alerts';

const NotificationsContext = createContext<
  | {
      notifications: Notification[];
      /** Closes what tells about one of them now. */
      closeAlerts: () => void;
    }
  | undefined
>(undefined);

/**
 * Follows what happens once for all of Studio, and tells the person about it
 * whether or not a plugin lists it.
 */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const notifications = useNotificationUpdates();
  const drafts = useMemo(
    () => notifications.filter((item) => item.kind === 'draft'),
    [notifications],
  );
  const saves = useMemo(
    () => notifications.filter((item) => item.kind === 'saved'),
    [notifications],
  );
  const closeDraftAlerts = useDraftAlerts(drafts);
  const closeSaveAlerts = useSaveAlerts(saves);
  const closeAlerts = useCallback(() => {
    closeDraftAlerts();
    closeSaveAlerts();
  }, [closeDraftAlerts, closeSaveAlerts]);
  const value = useMemo(
    () => ({ notifications, closeAlerts }),
    [notifications, closeAlerts],
  );

  return <NotificationsContext value={value}>{children}</NotificationsContext>;
}

export function useNotifications() {
  const context = useContext(NotificationsContext);

  if (!context) {
    throw new Error('useNotifications needs a NotificationsProvider.');
  }

  return context;
}
