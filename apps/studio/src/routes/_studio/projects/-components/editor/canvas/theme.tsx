import { getRouteApi } from '@tanstack/react-router';
import {
  colorVariable,
  type ProjectTheme,
  type SizeClass,
  type ThemeScheme,
} from '@texivora/kernel';
import {
  type CSSProperties,
  createContext,
  type ReactNode,
  use,
  useMemo,
  useSyncExternalStore,
} from 'react';
import { type CanvasTheme, sizeClassTheme } from '../../../-utils/canvas-theme';
import { defaultScheme, useProjectTheme } from '../../../-utils/theme';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

const CanvasThemeContext = createContext<CanvasTheme>({
  theme: undefined,
  projectTheme: undefined,
  saved: undefined,
  scheme: 'light',
  chosenScheme: 'light',
  size: undefined,
});

const darkDevice = '(prefers-color-scheme: dark)';

function subscribeToDevice(listener: () => void) {
  const media = window.matchMedia(darkDevice);
  media.addEventListener('change', listener);

  return () => media.removeEventListener('change', listener);
}

/** Which colors the person's own device asks for. */
function useDeviceScheme(): ThemeScheme {
  return useSyncExternalStore(
    subscribeToDevice,
    () => (window.matchMedia(darkDevice).matches ? 'dark' : 'light'),
    () => 'light',
  );
}

/** The colors that canvases show with a theme, and what was chosen to show. */
export function useCanvasScheme(theme: ProjectTheme | undefined) {
  const { scheme } = projectRoute.useSearch();
  const device = useDeviceScheme();

  return {
    scheme:
      scheme === 'system'
        ? device
        : (scheme ?? defaultScheme(theme?.colorScheme)),
    chosenScheme: scheme ?? theme?.colorScheme ?? 'light',
  };
}

/**
 * Gives every canvas in a project its theme, with the draft while there is
 * one, in the chosen scheme or the site's own, and the size class to show.
 */
export function ProjectCanvasTheme({ children }: { children: ReactNode }) {
  const { projectId } = projectRoute.useParams();
  const { size } = projectRoute.useSearch();
  const { theme, saved } = useProjectTheme(projectId);
  const { scheme, chosenScheme } = useCanvasScheme(theme);

  return (
    <CanvasThemeContext
      value={{
        theme,
        projectTheme: theme,
        saved: saved.data?.theme,
        scheme,
        chosenScheme,
        size,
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
 * Draws one page with the theme as a size class shows it: while `adapting`,
 * its spacing tokens and text styles shrink as they do on the published page.
 * It starts from the project's theme, not the one around it, because a page
 * drawn inside another page's editor must not adapt twice or inherit an
 * adaptation it turned off.
 */
export function SizeClassCanvasTheme({
  size,
  adapting,
  children,
}: {
  size: SizeClass;
  adapting: boolean;
  children: ReactNode;
}) {
  const canvas = useCanvasTheme();
  const value = useMemo(
    () => sizeClassTheme(canvas, size, adapting),
    [canvas, adapting, size],
  );

  return <CanvasThemeContext value={value}>{children}</CanvasThemeContext>;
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
