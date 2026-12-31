import type { ReactNode } from 'react';
import { addNotice, removeNotice } from './notices';

/** Short enough to stay out of the way; errors stay a little longer to read. */
export const noticeSeconds = {
  info: 3,
  success: 3,
  error: 4,
  warning: 8,
} as const;

/**
 * Brief notices about the outcome of an action. A plugin decides what they
 * look like.
 */
export const notify = {
  success: (title: string, description?: string) =>
    addNotice({
      type: 'success',
      title,
      description,
      stays: noticeSeconds.success,
    }),
  /** Done, with something the owner should know about. */
  warning: (title: string, description?: string) =>
    addNotice({
      type: 'warning',
      title,
      description,
      stays: noticeSeconds.warning,
    }),
  /** Another one with the same ID takes its place. */
  error: (title: string, description?: string, id?: string) =>
    addNotice({
      id,
      type: 'error',
      title,
      description,
      stays: noticeSeconds.error,
    }),
  /**
   * News that stays until the person closes it. Another one with the same ID
   * takes its place.
   */
  news: (
    id: string,
    title: string,
    { content, onClose }: { content: ReactNode; onClose: () => void },
  ) =>
    addNotice({
      id,
      type: 'info',
      title,
      content,
      onClose,
      stays: 'until-closed',
    }),
  /**
   * Something broke, which stays until the person has seen it. Its content can
   * have parts that open.
   */
  problem: (id: string, title: string, content: ReactNode) =>
    addNotice({ id, type: 'error', title, content, stays: 'until-closed' }),
  /** Something that was done for the person, with what it was. */
  done: (id: string, title: string, content: ReactNode) =>
    addNotice({ id, type: 'success', title, content, stays: 10 }),
  dismiss: removeNotice,
};
