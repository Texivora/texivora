import { createContext, type RefObject, use } from 'react';
import type { TemplateCaret } from '../../../-utils/text-template';

/**
 * Where the caret was when a text's editing last ended, so a value picked
 * from the action bar goes there. The action bar takes focus from the text,
 * which ends its editing.
 */
export const TextCaretContext = createContext<RefObject<TemplateCaret | null>>({
  current: null,
});

export function useTextCaret() {
  return use(TextCaretContext);
}
