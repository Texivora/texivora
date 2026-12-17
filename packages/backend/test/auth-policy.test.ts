import { expect, it } from 'vite-plus/test';
import { createAuthPolicy } from '../src/auth/policy';
import {
  prepareAuthRequest,
  sessionRequestHeaders,
} from '../src/auth/transport';
import { parseEnvironment } from '../src/config/environment';

const baseEnvironment = {
  BETTER_AUTH_SECRET: 'a'.repeat(40),
  BETTER_AUTH_URL: 'http://localhost:3000',
};

it('permits loopback HTTP only and rejects unsafe remote or non-canonical auth URLs', () => {
  expect(parseEnvironment(baseEnvironment).AUTH_IP_SOURCE).toBe('local');

  for (const url of [
    'http://example.com',
    'https://example.com/path',
    'https://user:secret@example.com',
    'https://example.com/?token=secret',
    'private-invalid-value',
  ]) {
    expect(() =>
      parseEnvironment({
        ...baseEnvironment,
        BETTER_AUTH_URL: url,
        AUTH_IP_SOURCE: 'cloudflare',
      }),
    ).toThrow('BETTER_AUTH_URL');
  }

  expect(() =>
    parseEnvironment({
      ...baseEnvironment,
      BETTER_AUTH_URL: 'https://studio.example.com',
    }),
  ).toThrow('AUTH_IP_SOURCE');
  expect(
    parseEnvironment({
      ...baseEnvironment,
      BETTER_AUTH_URL: 'https://studio.example.com',
      AUTH_IP_SOURCE: 'cloudflare',
    }).AUTH_IP_SOURCE,
  ).toBe('cloudflare');
});

it('treats named .localhost development addresses as local', () => {
  const portless = parseEnvironment({
    ...baseEnvironment,
    BETTER_AUTH_URL: 'https://studio.texivora.localhost',
  });
  expect(portless).toMatchObject({ isLocal: true, AUTH_IP_SOURCE: 'local' });

  const request = new Request(
    'https://studio.texivora.localhost/api/auth/get-session',
    { headers: { 'x-forwarded-for': '198.51.100.1' } },
  );
  const prepared = prepareAuthRequest(request, {
    BETTER_AUTH_URL: 'https://studio.texivora.localhost',
    AUTH_IP_SOURCE: 'local',
  });
  expect(prepared?.headers.get('x-texivora-client-ip')).toBe('127.0.0.1');
  expect(prepared?.headers.get('x-forwarded-for')).toBeNull();

  // A name that only ends like one is a remote address.
  for (const url of [
    'https://studio.localhost.example.com',
    'https://localhost-studio.example.com',
  ]) {
    expect(() =>
      parseEnvironment({ ...baseEnvironment, BETTER_AUTH_URL: url }),
    ).toThrow('AUTH_IP_SOURCE');
  }
});

it('sets secure host-only cookies on HTTPS with explicit database-backed session policy', () => {
  const policy = createAuthPolicy('https://studio.example.com');
  expect(policy.trustedOrigins).toEqual(['https://studio.example.com']);
  expect(policy.advanced).toMatchObject({
    useSecureCookies: true,
    trustedProxyHeaders: false,
    disableCSRFCheck: false,
    disableOriginCheck: false,
    crossSubDomainCookies: { enabled: false },
    defaultCookieAttributes: {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
    },
  });
  expect(policy.advanced.defaultCookieAttributes).not.toHaveProperty('domain');
  expect(policy.session).toMatchObject({
    expiresIn: 604800,
    updateAge: 86400,
    freshAge: 3600,
    cookieCache: { enabled: false },
  });
  expect(
    createAuthPolicy('http://localhost:3000').advanced.useSecureCookies,
  ).toBe(false);
});

it('ignores spoofed forwarding and internal headers on loopback', () => {
  const request = new Request('http://localhost:3000/api/auth/sign-in/email', {
    method: 'POST',
    body: '{}',
    headers: {
      'x-forwarded-for': '198.51.100.1',
      'cf-connecting-ip': '198.51.100.2',
      'x-texivora-client-ip': '198.51.100.3',
      'x-forwarded-host': 'evil.example',
      'x-forwarded-proto': 'https',
      cookie: 'opaque-session',
    },
  });
  const prepared = prepareAuthRequest(request, {
    BETTER_AUTH_URL: baseEnvironment.BETTER_AUTH_URL,
    AUTH_IP_SOURCE: 'local',
  });
  expect(prepared?.headers.get('x-texivora-client-ip')).toBe('127.0.0.1');
  expect(prepared?.headers.get('x-forwarded-for')).toBeNull();
  expect(prepared?.headers.get('cf-connecting-ip')).toBeNull();
  expect(prepared?.headers.get('x-forwarded-host')).toBeNull();
  expect(prepared?.headers.get('x-forwarded-proto')).toBeNull();
  expect(prepared?.headers.get('cookie')).toBe('opaque-session');
  expect(
    sessionRequestHeaders(request.headers).get('x-texivora-client-ip'),
  ).toBeNull();
});

it('requires runtime Cloudflare metadata and a single valid edge address', () => {
  const config = {
    BETTER_AUTH_URL: 'https://studio.example.com',
    AUTH_IP_SOURCE: 'cloudflare',
  } as const;
  const forged = new Request(
    'https://studio.example.com/api/auth/get-session',
    { headers: { 'cf-connecting-ip': '198.51.100.8' } },
  );
  expect(prepareAuthRequest(forged, config)).toBeNull();
  const edge = Object.assign(forged, { cf: { colo: 'TEST' } });
  expect(
    prepareAuthRequest(edge, config)?.headers.get('x-texivora-client-ip'),
  ).toBe('198.51.100.8');

  for (const address of ['not-an-ip', '198.51.100.8, 198.51.100.9', '']) {
    const invalid = Object.assign(
      new Request(forged.url, { headers: { 'cf-connecting-ip': address } }),
      { cf: {} },
    );
    expect(prepareAuthRequest(invalid, config)).toBeNull();
  }

  const ipv6 = Object.assign(
    new Request(forged.url, { headers: { 'cf-connecting-ip': '2001:db8::1' } }),
    { cf: {} },
  );
  expect(
    prepareAuthRequest(ipv6, config)?.headers.get('x-texivora-client-ip'),
  ).toBe('2001:db8::1');
  expect(
    prepareAuthRequest(
      new Request('https://other.example/api/auth/get-session'),
      config,
    ),
  ).toBeNull();
});
