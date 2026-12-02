import { expect, it } from 'vite-plus/test';
import {
  fetchFavicon,
  findIconLinks,
  isPublicUrl,
} from '../src/server/favicon';

const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0]);
const ico = new Uint8Array([0, 0, 1, 0, 1, 0, 16, 16]);

function site(pages: Record<string, () => Response>) {
  const requested: string[] = [];
  const fetcher = (async (input: string) => {
    requested.push(input);

    return pages[input]?.() ?? new Response(null, { status: 404 });
  }) as unknown as typeof fetch;

  return { fetcher, requested };
}

function redirect(location: string) {
  return new Response(null, { status: 302, headers: { location } });
}

it.each([
  'http://localhost/',
  'http://127.0.0.1/',
  'http://2130706433/',
  'http://0x7f.1/',
  'http://169.254.169.254/latest',
  'http://[::1]/',
  'http://router/',
  'http://db.internal/',
  'http://printer.local./',
  'https://user:pass@example.com/',
  'https://example.com:8443/',
  'ftp://example.com/',
])('never requests %s', async (address) => {
  expect(isPublicUrl(new URL(address))).toBe(false);
  const { fetcher, requested } = site({});
  expect(await fetchFavicon(address, fetcher)).toBeNull();
  expect(requested).toEqual([]);
});

it('uses the linked icon before favicon.ico', async () => {
  const { fetcher } = site({
    'https://example.com/app': () =>
      new Response('<link href="/i.png?a=1&amp;b=2" rel="shortcut icon">'),
    'https://example.com/i.png?a=1&b=2': () => new Response(png),
    'https://example.com/favicon.ico': () => new Response(ico),
  });
  const icon = await fetchFavicon('https://example.com/app', fetcher);
  expect(icon?.contentType).toBe('image/png');
});

it('falls back to favicon.ico and ignores pages returned in its place', async () => {
  const page = () => new Response('<html></html>');
  const found = site({
    'https://example.com/': page,
    'https://example.com/favicon.ico': () => new Response(ico),
  });
  const icon = await fetchFavicon('https://example.com/', found.fetcher);
  expect(icon?.contentType).toBe('image/x-icon');

  const missing = site({
    'https://example.com/': page,
    'https://example.com/favicon.ico': () =>
      new Response('<!doctype html><svg></svg>'),
  });
  expect(
    await fetchFavicon('https://example.com/', missing.fetcher),
  ).toBeNull();
});

it('checks every redirect and icon link before requesting it', async () => {
  const redirected = site({
    'https://example.com/': () => redirect('http://169.254.169.254/'),
  });
  await fetchFavicon('https://example.com/', redirected.fetcher);
  expect(redirected.requested).toEqual([
    'https://example.com/',
    'https://example.com/favicon.ico',
  ]);

  const linked = site({
    'https://example.com/': () =>
      new Response('<link rel=icon href=http://127.0.0.1/x.png>'),
  });
  await fetchFavicon('https://example.com/', linked.fetcher);
  expect(linked.requested).toEqual([
    'https://example.com/',
    'https://example.com/favicon.ico',
  ]);
});

it('stops redirect loops, rejects oversized icons and survives failures', async () => {
  const loop = site({
    'https://example.com/': () => redirect('/'),
    'https://example.com/favicon.ico': () =>
      new Response(new Uint8Array([...png, ...new Uint8Array(300 * 1024)])),
  });
  expect(await fetchFavicon('https://example.com/', loop.fetcher)).toBeNull();
  expect(loop.requested).toHaveLength(5);

  const broken = (async () => {
    throw new Error('offline');
  }) as unknown as typeof fetch;
  expect(await fetchFavicon('https://example.com/', broken)).toBeNull();
});

it('finds only icon links, with touch icons last', () => {
  const links = findIconLinks(
    `<link rel="stylesheet" href="/a.css"><link rel="apple-touch-icon" href="/t.png"><link rel='icon' type="image/svg+xml" href='/i.svg'>`,
    new URL('https://example.com/x/'),
  );
  expect(links.map((link) => link.pathname)).toEqual(['/i.svg', '/t.png']);
});
