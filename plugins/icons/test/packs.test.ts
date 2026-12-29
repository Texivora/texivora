import lucide from '@iconify-json/lucide/icons.json' with { type: 'json' };
import brands from '@iconify-json/simple-icons/icons.json' with {
  type: 'json',
};
import { afterEach, expect, it, vi } from 'vite-plus/test';
import {
  IconPackError,
  type PackStore,
  readUsableIcons,
  searchPacks,
  sendIcons,
} from '../src/index';
import { listOpenPacks, readOpenPack } from '../src/open-packs';

afterEach(() => vi.unstubAllGlobals());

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
      large: { body: `<path d="${'M0 0'.repeat(30_000)}"/>` },
    },
    aliases: { fine: { parent: 'good' }, gone: { parent: 'linked' } },
    width: 24,
    height: 24,
  });

  expect(Object.keys(usable.icons)).toEqual(['good']);
  expect(usable.aliases).toEqual({ fine: 'good' });
  expect(refused.map(({ icon }) => icon)).toEqual([
    'linked',
    'Bad Name',
    'large',
  ]);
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

it('keeps the license that the makers of an open pack wrote', async () => {
  const own = 'ISC License\n\nCopyright (c) Line drawers\n\nThe MIT License';
  const common =
    'ISC License:\n\nCopyright (c) 2004-2010 by Internet Systems Consortium, Inc.\nCopyright (c) 1995-2003 by Internet Software Consortium\n\nPermission';
  let status = 200;
  vi.stubGlobal('fetch', async (address: string) => {
    if (address.startsWith('https://raw.githubusercontent.com/')) {
      expect(address).toBe(
        'https://raw.githubusercontent.com/lines/lines/main/LICENSE',
      );

      return new Response(own, { status });
    }

    if (address.endsWith('/collections')) {
      return Response.json({
        lines: {
          name: 'Lines',
          total: 1,
          author: { name: 'Line drawers' },
          license: {
            title: 'ISC',
            spdx: 'ISC',
            url: 'https://github.com/lines/lines/blob/main/LICENSE',
          },
          samples: ['test'],
        },
      });
    }

    return Response.json(
      address.includes('spdx-license-list')
        ? { licenseText: common }
        : { version: '1.0.0', ...pack('<path d="M0 0"/>') },
    );
  });
  const [lines] = await listOpenPacks();
  const license = async () => (await readOpenPack(lines!)).content.license;

  expect(await license()).toContain(own);

  // Without that file, its author is named and nobody else.
  status = 404;
  expect(await license()).toContain(
    'ISC License:\n\nCopyright (c) Line drawers\n\nPermission',
  );

  // Not reading it now is no reason to leave out who made the icons.
  status = 503;
  await expect(license()).rejects.toThrow('could not be reached');
});

it('searches packs as one list, with the closest names first', () => {
  const lines = { id: 'lines', names: ['arrow', 'arrow-up'], aliases: {} };
  const brands = {
    id: 'brands',
    names: ['arrow', 'bow-arrow', 'dart'],
    aliases: { arrowhead: 'dart' },
  };

  expect(
    searchPacks([lines, brands], 'Arrow').map(
      ({ pack, name }) => `${pack.id}:${name}`,
    ),
  ).toEqual([
    'lines:arrow',
    'brands:arrow',
    'lines:arrow-up',
    'brands:bow-arrow',
    'brands:dart',
  ]);
});
