import { describe, expect, it } from 'vite-plus/test';
import {
  redirectLocation,
  redirectLoops,
  redirectSources,
  siteRedirect,
} from './redirects';

function redirect(source: string, target: string) {
  return siteRedirect.parse({ source, target });
}

/** Where a visit goes with these redirects. */
function visit(address: string, ...redirects: [string, string][]) {
  const url = new URL(address, 'https://site.example');
  const all = redirects.map(([source, target]) => redirect(source, target));
  const source = redirectSources(url.pathname).find((item) =>
    all.some((candidate) => candidate.source === item),
  );
  const found = all.find((candidate) => candidate.source === source);

  return found && redirectLocation(found, url);
}

describe('redirects', () => {
  it('reads the old address as people paste it', () => {
    for (const written of [
      '/Blog/Hello/',
      'blog/hello',
      'https://old.example/blog/hello/',
      '//blog//hello',
    ]) {
      expect(redirect(written, '/x').source).toBe('/blog/hello');
    }

    expect(redirect('/caf%C3%A9', '/x').source).toBe('/café');
  });

  it.each([
    ['/', '/x'],
    ['https://old.example', '/x'],
    ['/a?p=1', '/x'],
    ['/a*', '/x'],
    ['/*/a', '/x'],
    ['/a', '/x/*'],
    ['/a/*', '/x*'],
    ['/a', 'example.com/x'],
    ['/a', 'javascript:alert(1)'],
    ['/a', 'https://user:pass@example.com/'],
  ])('refuses %s to %s', (source, target) => {
    expect(siteRedirect.safeParse({ source, target }).success).toBe(false);
  });

  it('sends an address, and all below one, where they lead', () => {
    const blog: [string, string] = ['/blog/*', '/posts/*'];

    expect(visit('/About-Us/', ['/about-us', '/about'])).toBe(
      'https://site.example/about',
    );
    expect(visit('/caf%C3%A9', ['/café', '/coffee'])).toBe(
      'https://site.example/coffee',
    );
    expect(visit('/blog/2024/Hello%20you', blog)).toBe(
      'https://site.example/posts/2024/Hello%20you',
    );
    expect(visit('/blog/old', blog, ['/blog/old', '/new'])).toBe(
      'https://site.example/new',
    );
    expect(visit('/blog/a/b', blog, ['/blog/a/*', 'https://a.example/*'])).toBe(
      'https://a.example/b',
    );
    expect(visit('/blog', blog)).toBeUndefined();
    expect(visit('/blog/x?from=mail', ['/blog/*', '/posts'])).toBe(
      'https://site.example/posts?from=mail',
    );
  });

  it('never leaves the site by what a visitor typed', () => {
    for (const address of [
      '/old//evil.example',
      '/old/%2F%2Fevil.example',
      '/old/%5C%5Cevil.example',
      '/old/%2e%2e//evil.example/x',
      '/old/x@evil.example',
    ]) {
      const location = visit(address, ['/old/*', '/*']);

      expect(new URL(location ?? 'https://site.example').host).toBe(
        'site.example',
      );
      expect(
        new URL(
          visit(address, ['/old/*', 'https://new.example/*']) ??
            'https://new.example',
        ).host,
      ).toBe('new.example');
    }
  });

  it('finds redirects that only lead to each other', () => {
    const none = () => false;
    const back = redirect('/b', '/a');

    expect(redirectLoops(redirect('/a', '/b'), [back], none)).toBe(true);
    expect(redirectLoops(redirect('/a/*', '/a/b/*'), [], none)).toBe(true);
    expect(redirectLoops(redirect('/*', '/welcome'), [], none)).toBe(true);
    expect(
      redirectLoops(redirect('/*', '/welcome'), [], (path) =>
        ['/welcome'].includes(path),
      ),
    ).toBe(false);
    expect(
      redirectLoops(redirect('/a', '/b'), [redirect('/b', '/c')], none),
    ).toBe(false);
    expect(redirectLoops(redirect('/a/*', '/b/*'), [], none)).toBe(false);
  });
});
