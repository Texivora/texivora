import {
  linkOptions,
  notFound,
  redirect,
  useRouter,
} from '@tanstack/react-router';
import type { z } from 'zod';
import { settingsLocation, settingsViewSearchSchema } from './location';

export function settingsMask(path: string, search: unknown = {}) {
  const visible = settingsViewSearchSchema
    .omit({ panel: true, type: true })
    .parse(search);

  return linkOptions({
    to: '/settings/$',
    params: { _splat: path === 'index' ? '' : path },
    search: visible,
  });
}

export function useSettingsNavigate() {
  const router = useRouter();

  return (
    updates: Partial<z.infer<typeof settingsViewSearchSchema>>,
    replace = false,
  ) => {
    const current = router.state.location;
    const search = { ...current.search, ...updates };

    return router.navigate({
      to: '.',
      resetScroll: false,
      replace,
      search: (previous) => ({ ...previous, ...updates }),
      ...(current.search.settings === undefined
        ? {}
        : { mask: settingsMask(current.search.settings, search) }),
    });
  };
}

export function settingsRedirect(pathname: string, search: unknown) {
  const location = settingsLocation(pathname);
  const scope = location.scope;

  if (!scope) {
    return notFound();
  }

  const path = location.path;
  const visible = settingsViewSearchSchema
    .omit({ panel: true, type: true })
    .parse(search);

  return redirect({
    to: '/',
    replace: true,
    search: { ...visible, settings: path || 'index' },
    mask: settingsMask(path, visible),
  });
}
