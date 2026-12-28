import {
  colorScheme,
  createPageDocument,
  nextOption,
  type PluginAction,
  starterTheme,
} from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import { renderSite, schemeScript } from '../src/index';

function toggle(...values: PluginAction['options'][number]['value'][]) {
  return {
    label: 'Toggle theme',
    setting: 'colorScheme',
    options: values.map((value) => ({
      value,
      label: value,
      icon: { body: `<path id="${value}"/>`, width: 24, height: 24 },
    })),
  } satisfies PluginAction;
}

/** A browser with a page in a scheme, as far as the script needs one. */
function browser(scheme: string, saved?: string, isDark = false) {
  const root = { dataset: { scheme } };
  const storage = new Map(saved ? [['color-scheme', saved]] : []);
  const listeners = new Map<string, (event: unknown) => void>();
  new Function(
    'document',
    'localStorage',
    'addEventListener',
    'matchMedia',
    schemeScript,
  )(
    { documentElement: root },
    {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
    (type: string, listener: () => void) => listeners.set(type, listener),
    () => ({ matches: isDark }),
  );

  return {
    root,
    saved: () => storage.get('color-scheme'),
    press: (schemes: string) =>
      listeners.get('click')!({
        target: { closest: () => ({ dataset: { schemes } }) },
      }),
  };
}

it('chooses the same option in a browser as in Studio', () => {
  for (const action of [toggle('light', 'dark'), toggle('dark', 'system')]) {
    const schemes = action.options.map(({ value }) => value).join(' ');

    for (const site of colorScheme.options) {
      for (const device of ['light', 'dark'] as const) {
        const { root, press, saved } = browser(
          site,
          undefined,
          device === 'dark',
        );
        press(schemes);
        const { value } = nextOption(action, site, device);

        expect(root.dataset.scheme).toBe(value);
        expect(saved()).toBe(value);
      }
    }
  }
});

it('starts with what the visitor chose before, if a site knows it', () => {
  expect(browser('light', 'dark').root.dataset.scheme).toBe('dark');
  expect(browser('light', '"><script>').root.dataset.scheme).toBe('light');
});

it('publishes the script only for a site that has a use for it', () => {
  const plugin = crypto.randomUUID();
  const pack = crypto.randomUUID();
  const home = createPageDocument();
  home.nodes.push({
    id: 'toggle',
    parentId: 'root',
    type: 'icon',
    icon: { pack, name: 'star' },
    label: '',
    width: { mode: 'fixed', value: 24 },
    height: { mode: 'fixed', value: 24 },
    action: { type: 'plugin', plugin, action: 'toggleTheme' },
  });

  const files = (pluginActions?: ReadonlyMap<string, PluginAction>) => {
    const rendered = renderSite({
      name: 'Site',
      description: '',
      theme: starterTheme(),
      pages: [
        { id: 'home', name: 'Home', slug: '', document: home },
        {
          id: 'about',
          name: 'About',
          slug: 'about',
          document: createPageDocument(),
        },
      ],
      icons: new Map([
        [`${pack}/star`, { body: '<path id="star"/>', width: 24, height: 24 }],
      ]),
      pluginActions,
    });

    return (path: string) => rendered.find((file) => file.path === path)!.body;
  };

  const plain = files();
  const chosen = files(
    new Map([[`${plugin}/toggleTheme`, toggle('light', 'dark')]]),
  );

  expect(plain('index.html')).not.toMatch(/<script|<button|data-scheme/);
  expect(plain('_site/_theme.css')).not.toContain('data-scheme');
  // Every page follows the choice, also one without a button.
  expect(chosen('about/index.html')).toContain(
    `<script>${schemeScript}</script>`,
  );
  expect(chosen('about/index.html')).toContain('data-scheme="light"');
  expect(chosen('_site/_theme.css')).toContain(':root[data-scheme=dark]{');
  // The icon of what is chosen takes the place of the element's own.
  expect(chosen('index.html')).toContain(
    '<button class="action" type="button" data-schemes="light dark" aria-label="Toggle theme">',
  );
  expect(chosen('index.html')).toMatch(/in-dark[^>]*><path id="dark"/);
  expect(chosen('index.html')).not.toContain('id="star"');
});
