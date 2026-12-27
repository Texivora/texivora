import lucide from '@iconify-json/lucide/icons.json' with { type: 'json' };
import brands from '@iconify-json/simple-icons/icons.json' with {
  type: 'json',
};
import { expect, it } from 'vite-plus/test';
import {
  IconPackError,
  type PackStore,
  readUsableIcons,
  sendIcons,
} from '../src/index';

function pack(body: string) {
  return { icons: { test: { body } }, width: 24, height: 24 };
}

it('reads open packs as they are published', () => {
  const { pack: lines, refused } = readUsableIcons(lucide);

  expect(refused).toEqual([]);
  expect(lines.icons.house).toMatchObject({ width: 24, height: 24 });
  expect(lines.icons.house!.body).toContain('stroke="currentColor"');
  expect(lines.icons[lines.aliases.home!]).toBe(lines.icons.house);
  expect(Object.keys(readUsableIcons(brands).pack.icons)).toContain('github');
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

  expect(readUsableIcons(pack(body)).pack.icons.test!.body).toBe(body);
});

it('leaves out every icon that could do more than draw', () => {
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
    expect(readUsableIcons(pack(body)).pack.icons, body).toEqual({});
  }
});

it('refuses other files', () => {
  for (const input of [null, {}, { icons: {} }, { icons: { a: {} } }]) {
    expect(() => readUsableIcons(input)).toThrow(IconPackError);
  }
});

it('sends nothing more once it is stopped', async () => {
  const stop = new AbortController();
  const done: string[] = [];
  const store: PackStore = {
    storeFile: async (file) => {
      await new Promise((resolve) => setTimeout(resolve));
      stop.abort();
      done.push(`file ${file}`);
    },
    finish: async () => {
      done.push('finish');
    },
  };
  const icon = { body: '<path d="M0 0"/>', width: 24, height: 24 };
  const icons = Object.fromEntries(
    Array.from({ length: 2000 }, (_, index) => [`icon-${index}`, icon]),
  );

  await expect(
    sendIcons(store, { icons }, { signal: stop.signal }),
  ).rejects.toThrow();
  // Those that were on their way are waited for, so they can be deleted.
  expect(done).toEqual(['file 0', 'file 1', 'file 2', 'file 3']);
});
