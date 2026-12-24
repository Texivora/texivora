import { expect, it } from 'vite-plus/test';
import { parseWebAddress, type Send } from '../src/website/address';
import { createDownloader } from '../src/website/download';

type Answers = Record<string, () => Response>;

/** Answers lookups from `names` and requests from `pages`, and notes them. */
function network(names: Record<string, string[]>, pages: Answers) {
  const asked: string[] = [];

  const send: Send = async (address, init) => {
    const url = new URL(address);

    if (url.hostname === 'cloudflare-dns.com') {
      const type = url.searchParams.get('type') === 'A' ? 1 : 28;
      const data = names[url.searchParams.get('name')!] ?? [];

      return Response.json({
        Answer: data
          .filter((ip) => ip.includes(':') === (type === 28))
          .map((ip) => ({ type, data: ip })),
      });
    }

    expect(init.redirect).toBe('manual');
    asked.push(address);

    return pages[address]?.() ?? new Response(null, { status: 404 });
  };

  return { asked, ...createDownloader(send) };
}

function html(text: string) {
  return () => new Response(text, { headers: { 'content-type': 'text/html' } });
}

function redirect(location: string) {
  return () => new Response(null, { status: 302, headers: { location } });
}

it('takes public website addresses, and no others', () => {
  expect(parseWebAddress(' acme.com/shop#top ')?.href).toBe(
    'https://acme.com/shop',
  );
  expect(parseWebAddress('http://acme.com')?.href).toBe('https://acme.com/');

  for (const address of [
    '',
    'acme',
    'localhost',
    'app.localhost',
    'printer.local',
    'db.internal',
    'acme.com.',
    'acme.com:8443',
    'https://me:secret@acme.com',
    'ftp://acme.com',
    'file:///etc/passwd',
    '127.0.0.1',
    '2130706433',
    '0x7f.1',
    '169.254.169.254',
    '8.8.8.8',
    'https://[::1]/',
    'https://[::ffff:10.0.0.1]/',
  ]) {
    expect(parseWebAddress(address), address).toBeUndefined();
  }
});

it.each([
  ['a private address', ['10.0.0.8']],
  ['one private address among public ones', ['93.184.215.14', '192.168.1.1']],
  ['a private IPv6 address', ['fd00::1']],
  ['a mapped address', ['::ffff:127.0.0.1']],
  ['a cloud metadata address', ['169.254.169.254']],
  ['no address', []],
])('never asks a name with %s', async (_name, addresses) => {
  const { page, asked } = network({ 'acme.com': addresses }, {});

  await expect(page('https://acme.com/')).rejects.toThrow('public internet');
  expect(asked).toEqual([]);
});

it('checks every redirect like the first address, and stops at too many', async () => {
  const { page, asked } = network(
    { 'acme.com': ['93.184.215.14'], 'inside.com': ['10.0.0.8'] },
    {
      'https://acme.com/': redirect('/home'),
      'https://acme.com/home': html('<p>Hi</p>'),
      'https://acme.com/a': redirect('https://inside.com/'),
      'https://acme.com/b': redirect('http://acme.com/'),
      'https://acme.com/c': redirect('https://127.0.0.1/'),
      'https://acme.com/loop': redirect('/loop'),
    },
  );

  expect(await page('https://acme.com/')).toMatchObject({ text: '<p>Hi</p>' });
  await expect(page('https://acme.com/a')).rejects.toThrow('public internet');
  await expect(page('https://acme.com/b')).rejects.toThrow('public internet');
  await expect(page('https://acme.com/c')).rejects.toThrow('public internet');
  await expect(page('https://acme.com/loop')).rejects.toThrow('too often');
  expect(asked.some((address) => !address.startsWith('https://acme.com'))).toBe(
    false,
  );
});

it('reads only as much as it needs, of the kind it asked for', async () => {
  let sent = 0;
  const endless = () =>
    new Response(
      new ReadableStream({
        pull(controller) {
          sent += 100_000;
          controller.enqueue(new Uint8Array(100_000).fill(97));
        },
      }),
      { headers: { 'content-type': 'text/html; charset=utf-8' } },
    );
  const css = () =>
    new Response('a { color: red }', {
      headers: { 'content-type': 'text/css' },
    });
  const { page, stylesheet } = network(
    { 'acme.com': ['93.184.215.14'] },
    {
      'https://acme.com/': endless,
      'https://acme.com/data': () => Response.json({ secret: true }),
      'https://acme.com/site.css': css,
    },
  );

  expect((await page('https://acme.com/')).text).toHaveLength(2_000_000);
  expect(sent).toBeLessThan(2_500_000);
  await expect(page('https://acme.com/data')).rejects.toThrow('something else');

  // All stylesheets share one allowance, however many are read at once.
  sent = 0;
  const big = network(
    { 'acme.com': ['93.184.215.14'] },
    {
      'https://acme.com/big.css': () =>
        new Response(endless().body, {
          headers: { 'content-type': 'text/css' },
        }),
    },
  );
  await Promise.all(
    Array.from({ length: 12 }, () =>
      big.stylesheet('https://acme.com/big.css'),
    ),
  );
  expect(sent).toBeLessThan(6_000_000);

  const sheets = await Promise.all(
    Array.from({ length: 20 }, () => stylesheet('https://acme.com/site.css')),
  );
  expect(sheets.filter(Boolean)).toHaveLength(12);
  expect(await stylesheet('https://acme.com/data')).toBeUndefined();
});
