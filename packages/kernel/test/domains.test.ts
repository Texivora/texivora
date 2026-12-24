import { describe, expect, it } from 'vite-plus/test';
import { customDomain, domainPointer, domainProof } from '../src/domains';

describe('custom domains', () => {
  it.each([
    ['www.example.com', 'www.example.com'],
    [' WWW.Example.COM. ', 'www.example.com'],
    ['example.co.uk', 'example.co.uk'],
    ['bücher.example.de', 'xn--bcher-kva.example.de'],
    ['someone.github.io', 'someone.github.io'],
  ])('stores %s as %s', (input, stored) => {
    expect(customDomain.parse(input)).toBe(stored);
  });

  it.each([
    '',
    'example',
    'localhost',
    'printer.local',
    'site.internal',
    '127.0.0.1',
    '2130706433',
    '[::1]',
    '*.example.com',
    'example.com:8080',
    'example.com/path',
    'https://example.com',
    'user@example.com',
    'a..example.com',
    '-a.example.com',
    'under_score.example.com',
    `${'a'.repeat(64)}.example.com`,
    // Suffixes, which nobody owns.
    'com',
    'co.uk',
    'github.io',
    // Ours.
    'texivora.app',
    'someone.texivora.app',
    'www.texivora.com',
  ])('refuses %s', (input) => {
    expect(customDomain.safeParse(input).success).toBe(false);
  });

  it('asks for the proof on the domain someone registered', () => {
    expect(domainProof('shop.example.co.uk', 'abc')).toEqual({
      host: '_texivora',
      name: '_texivora.example.co.uk',
      value: 'texivora-verify=abc',
    });
  });

  it.each([
    ['www.example.com', 'www'],
    ['shop.eu.example.co.uk', 'shop.eu'],
    ['example.co.uk', '@'],
  ])('names the record of %s the way a provider asks for it', (name, host) => {
    expect(domainPointer(name, 'abc', 'domains.example.test')).toEqual({
      host,
      name,
      value: 'abc.domains.example.test',
    });
  });
});
