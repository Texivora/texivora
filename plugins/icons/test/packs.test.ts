import lucide from '@iconify-json/lucide/icons.json' with { type: 'json' };
import brands from '@iconify-json/simple-icons/icons.json' with {
  type: 'json',
};
import { expect, it } from 'vite-plus/test';
import {
  IconPackError,
  iconSubset,
  readIconPack,
  readUsableIcons,
} from '../src/index';

function pack(body: string) {
  return { icons: { test: { body } }, width: 24, height: 24 };
}

it('reads the packs Texivora offers', () => {
  const { icons, aliases } = readIconPack(lucide);

  expect(icons.house).toMatchObject({ width: 24, height: 24 });
  expect(icons.house!.body).toContain('stroke="currentColor"');
  expect(icons[aliases.home!]).toBe(icons.house);
  expect(Object.keys(readIconPack(brands).icons)).toContain('github');
});

it('keeps the named icons of a pack, by any plain name', () => {
  const { icons } = readIconPack(lucide);
  const subset = readIconPack(iconSubset(lucide, ['home', 'search']));

  expect(subset.icons).toEqual({ home: icons.house, search: icons.search });
  expect(() => iconSubset(lucide, ['no-such-icon'])).toThrow('no-such-icon');
});

it('leaves out the icons of an open pack that do more than draw', () => {
  const { pack: usable, refused } = readUsableIcons({
    icons: {
      good: { body: '<path d="M0 0"/>' },
      linked: { body: '<use href="#a"/>' },
      'Bad Name': { body: '<path d="M0 0"/>' },
    },
    aliases: { fine: { parent: 'good' }, gone: { parent: 'linked' } },
    width: 24,
    height: 24,
  });

  expect(Object.keys(usable.icons)).toEqual(['good']);
  expect(usable.aliases).toEqual({ fine: 'good' });
  expect(refused.map(({ icon }) => icon)).toEqual(['linked', 'Bad Name']);
});

it('keeps a drawing', () => {
  const body =
    '<g fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16v.5l-1e1 2z"/><circle cx="12" cy="12" r="3"/></g>';

  expect(readIconPack(pack(body)).icons.test!.body).toBe(body);
});

it('refuses a pack with an icon that could do more than draw', () => {
  for (const body of [
    '<script>alert(1)</script>',
    '<path d="M0 0" onload="alert(1)"/>',
    '<g><foreignObject><b>Hi</b></foreignObject></g>',
    '<a href="javascript:alert(1)"><path d="M0 0"/></a>',
    '<use href="#other"/>',
    '<image href="https://example.com/a.png"/>',
    '<style>path{fill:red}</style>',
    '<path style="fill:red" d="M0 0"/>',
    '<path fill="url(https://example.com)" d="M0 0"/>',
    '<path d="M0 0&quot; onload=&quot;alert(1)"/>',
    '<animate attributeName="href"/>',
    '<!-- note --><path d="M0 0"/>',
    '<![CDATA[<script>]]>',
    '<SCRIPT/>',
    'text',
    '',
    '<g>'.repeat(50),
  ]) {
    expect(() => readIconPack(pack(body)), body).toThrow(IconPackError);
  }
});

it('refuses other files', () => {
  for (const input of [null, {}, { icons: {} }, { icons: { a: {} } }]) {
    expect(() => readIconPack(input)).toThrow(IconPackError);
  }
});
