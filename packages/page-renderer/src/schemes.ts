import {
  type ColorScheme,
  chosenOption,
  colorScheme,
  type PluginAction,
} from '@texivora/kernel';

/**
 * Lets visitors choose how a site looks. It remembers what they chose in their
 * browser, and shows it before the page is drawn, so nothing flashes. It is the
 * only script of a published site: the same on every one, so that a content
 * policy can allow exactly this by its hash. After a change to it, add its new
 * hash to those that the sites Worker allows, and leave the old ones there for
 * sites that were published with them.
 *
 * What a press chooses is the same as `nextOption` in the kernel.
 */
export const schemeScript = `(() => {
  const root = document.documentElement;
  const key = 'color-scheme';

  function show() {
    try {
      const saved = localStorage.getItem(key);

      if (['light', 'dark', 'system'].includes(saved)) {
        root.dataset.scheme = saved;
      }
    } catch {}
  }

  show();
  addEventListener('pageshow', show);
  addEventListener('click', (event) => {
    const button = event.target.closest('[data-schemes]');

    if (!button) {
      return;
    }

    const options = button.dataset.schemes.split(' ');
    let chosen = root.dataset.scheme;

    if (chosen === 'system' && !options.includes(chosen)) {
      chosen = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }

    root.dataset.scheme = options[(options.indexOf(chosen) + 1) % options.length];

    try {
      localStorage.setItem(key, root.dataset.scheme);
    } catch {}
  });
})();`;

/** What makes a button go through the options of an action, for the script. */
export function schemeButton({ options }: PluginAction) {
  return `type="button" data-schemes="${options.map(({ value }) => value).join(' ')}"`;
}

const devices = ['light', 'dark'] as const;

/** Names when something is shown: for a site's scheme, on a kind of device. */
function shownIn(site: ColorScheme, device: (typeof devices)[number]) {
  return site === 'system' ? `in-system-${device}` : `in-${site}`;
}

/**
 * The classes of something that shows only while an option is chosen. When
 * none is, the first one shows.
 */
export function optionClass(action: PluginAction, value: ColorScheme) {
  const names = colorScheme.options.flatMap((site) =>
    devices.flatMap((device) => {
      const chosen = chosenOption(action, site, device) ?? action.options[0]!;

      return chosen.value === value ? [shownIn(site, device)] : [];
    }),
  );

  return ['option', ...new Set(names)].join(' ');
}

/** Rules for buttons that change the scheme, and what they show. */
export const schemeCss = [
  'button{padding:0;border:0;background:none;color:inherit;font:inherit;cursor:pointer}',
  'button.action{width:100%;height:100%}',
  '.option{display:none}',
  ':root[data-scheme=light] .in-light,:root[data-scheme=dark] .in-dark{display:block}',
  ...devices.map(
    (device) =>
      `@media (prefers-color-scheme:${device}){:root[data-scheme=system] .${shownIn('system', device)}{display:block}}`,
  ),
];
