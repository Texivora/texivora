import { createContext, type ReactNode, useContext } from 'react';

/** The header action region supplied by the host of a project screen. */
export const ScreenActionsContext = createContext<
  ((children: ReactNode) => ReactNode) | null
>(null);

/** Places controls in the shared screen header while keeping their state local. */
export function ScreenActions({ children }: { children: ReactNode }) {
  const renderActions = useContext(ScreenActionsContext);

  return renderActions?.(children) ?? null;
}
