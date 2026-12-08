import { createContext } from 'react';

export const EditorHeaderContext = createContext<{
  leading: HTMLElement | null;
  trailing: HTMLElement | null;
}>({ leading: null, trailing: null });
