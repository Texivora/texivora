import {
  colorVariable,
  type ProjectTheme,
  type ThemeScheme,
} from '@texivora/kernel';
import { type CSSProperties, createContext, type ReactNode, use } from 'react';
import { defaultScheme, useProjectTheme } from '../../../-utils/theme';

type CanvasTheme = {
  /** The theme canvases draw with: the draft while there is one. */
  theme: ProjectTheme | undefined;
  /** The saved theme, which publishing uses. */
  saved: ProjectTheme | undefined;
  scheme: ThemeScheme;
};

const CanvasThemeContext = createContext<CanvasTheme>({
  theme: undefined,
  saved: undefined,
  scheme: 'light',
});

/**
 * Gives every canvas in a project its theme, with the draft while there is
 * one, in the chosen scheme or the site's own.
 */
export function ProjectCanvasTheme({
  projectId,
  scheme,
  children,
}: {
  projectId: string;
  scheme: ThemeScheme | undefined;
  children: ReactNode;
}) {
  const { theme, saved } = useProjectTheme(projectId);

  return (
    <CanvasThemeContext
      value={{
        theme,
        saved: saved.data?.theme,
        scheme: scheme ?? defaultScheme(theme?.colorScheme),
      }}
    >
      {children}
    </CanvasThemeContext>
  );
}

export function useCanvasTheme() {
  return use(CanvasThemeContext);
}

/**
 * The theme's colors as custom properties, in one scheme. Elements refer to
 * them with `var()`, as published pages do, so switching the scheme or
 * editing a color repaints without restyling each element.
 */
export function themeVariables(
  theme: ProjectTheme | undefined,
  scheme: ThemeScheme,
): CSSProperties {
  return Object.fromEntries(
    (theme?.colors ?? []).map((token) => [
      colorVariable(token.id),
      token[scheme],
    ]),
  );
}
